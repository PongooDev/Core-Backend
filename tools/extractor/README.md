# Extractor

Maintainer tool. Reads a build's paks with [CUE4Parse](https://github.com/FabianFG/CUE4Parse) and writes the shared
game data in `gamedata/`, which is committed so users never run this.

```
dotnet run -c Release --project tools/extractor -- "<build folder with FortniteGame and Engine>" <aes key>
```

From 14.40 (CL 14550713) on, a build's packages lie in IoStore containers (`.utoc`, `.ucas`) and name no properties: the
build's type mappings (a `.usmap`, made from its exe's reflection data) are the sixth argument, and without them the
extractor stops. `global.utoc` holds no package.

The engine version and changelist come from the build's `Engine/Build/Build.version`. A build that ships without one
(1.10, CL 3790078) takes them as a fourth argument, after the output folder, in its User-Agent's form:
`4.19.0-3790078+++Fortnite+Release-Cert`. UE 4.16, 4.19, 4.20 (2.5, CL 3889387, the first 4.20 build), 4.22 (7.00, CL 4629139) and 4.21 (5.0, CL 4214610, the
first 4.21 build; 5.10, CL 4240749; 5.21, CL 4288479; 5.30, CL 4305896) are mapped. 4.19 writes soft references with their
object name (`/Game/Path/Asset.Asset`); zone themes' tile classes and mission generators' primary missions are kept as
packages, as 4.16 writes them, so overlays only hold the builds' own differences.

- `quests.json`: every quest's type, objectives, rewards and prerequisites. 5.0 (CL 4214610) moves Save the World's quest
  rewards out of the quests into the table their `RewardsTable` names (`Quests/QuestRewards`, FortQuestRewardTableRow rows
  by QuestTemplateId: Hidden rows are hidden rewards, each Selectable row a choice of its own), which the extractor reads
  back into `rewards`, `hiddenRewards` and `selectableRewards`; a quest done by some of its objectives carries
  `objectiveCompletionCount` (5.0's HordeQuest_Hidden_0-7). 5.0's first overlay predates this and had no quest rewards
  (Core-Backend #298); earlier builds name no RewardsTable.
- `items.json`: every item definition's class, the profile it lives in (`profile` for account items, `theater` for
  world items; from 1.7.2, CL 3700114, `metadata` for storm shields and deployable bases; 3.0's Hoverboard, a FortPersonalVehicleItemDefinition, is an account item) and its stack limit (the asset's `MaxStackSize`, else the class constructor's default). World items of
  weapon definitions (weapons, traps, building pieces) that have durability (`bItemHasDurability`, unless the asset
  turns it off) carry `maxDurability`, the MCP template's static_max_durability: GetMaxDurability at level 0, from the
  definition's `WeaponStatHandle` row (`BaseLevel`, `DurabilityScale`) and its `WeaponDurabilityRarity` row
  (`DurabilityRowName`) at the item's rarity; 1 when either row is missing.
  World items the game never saves to a profile (`bNeverPersisted` on the asset, else the class constructor's: set for
  `FortNeverPersistItemDefinition`, backpacks and emotes) carry `neverPersisted: true`. Items that count toward the
  account vault or backpack limit (`bInventorySizeLimited` on the asset, else the class constructor's) carry
  `inventorySizeLimited: true`.
  World items with a `DisassembleRecipe` (what the backpack's recycle, 1.11's DisassembleWorldItems, gives back) carry
  its row (`disassembleRecipe`) and `disassembleLootPercent`, [DisassembleDurabilityDegradeMinLootPercent,
  DisassembleDurabilityDegradeMaxLootPercent] (the constructor's 0.2 and 0.8 when unset); `upgrades.json` holds those
  rows' results as `disassembleRecipes`.
  Schematics with a `CraftingRecipe` row (CraftingRecipes_New: what the backpack's Craft, 1.11's CraftWorldItem, costs
  and makes) carry it as `craftingRecipe`; `upgrades.json` holds those rows (costs, results, catalysts) as
  `craftingRecipes`. Account items with an `UpgradeRarityRecipeHandle` (from 1.10: the MetaRecipes row Flux's
  UpgradeItemRarity uses) carry it as `rarityUpgrade`. Only 2.1's and later overlays have these so far (Cert's
  committed files, 1.10's and 1.11's overlays predate them).
  Badges carry their MCP template's static_cardpack_reward (`cardPackReward`, BadgeCardPackReward) and
  static_item_rewards (`itemRewards`, ItemRewards {templateId, quantity}).
  Item caches (4.0's `FortItemCacheItemDefinition`, world items) carry the card pack they open into (`cardPackReward`,
  CardPackReward).

Item template ids are resolved with the build's own asset manager rules (`PrimaryAssetTypesToScan` in
`DefaultGame.ini`): an asset gets the type of the rule whose directory holds it and whose base class it derives from.
- `dailyrewards.json`: the daily login reward schedules from `DefaultGameData` (from 1.7.2, the
  `DailyRewardScheduleDefinitions` asset it points to), rows in lookup order.
- `homebasenodes.json`, `squads.json`: the skill tree (nodes, pages) and squads from the homebase manager.
- `banners.json`: the banner icon and color rows by category, from the homebase manager's HomebaseBannerIconData and
  HomebaseBannerColorData; 2.4.2 (CL 3870737) moved them to DefaultGameData (BannerIconData, BannerColorData).
- `characters.json`: gameplay tags, required tags and manager flags of heroes, survivors and defenders.
- `cardpacks.json`: each card pack's loot tier group, tier, choice flag and display level.
- `objectivestats.json`: the quest objective stat table (type, target tags, condition, and source and context tags
  when a row has them).
- `creativeplots.json`: the Creative islands that are in the build but not in its Island Select (Creative_CreateIsland_UI),
  whose playset has a level in the paks or actors of its own.
- `creativeitems.json`: what the Creative inventory (CreativeItemDefList) has no row for, by primary asset type and
  category: playset items whose playset places actors that are all in the paks, and device traps with a name and an icon
  that no listed item places.
- `creativeassets.json`: what a host's own item in Creative (src/events/creativeownitems.js) is looked up in beside `items.json`, by
  the asset registry's primary asset types and DefaultGame.ini's scanned folders: the AthenaGadgets, the Consumables, the item that
  places each playset, the ammunition, traps, weapons and world items of a class `items.json` leaves out, and as Unknown
  `items.json`'s items of another or no type and the items outside the scanned folders, a plugin's too (a folder scanned for another
  type doesn't count: Bodyguard's two pistols); LeftOut: the vehicles and the items of the plugins that are left out; {} on a build
  without CreativeItemDefList. A file with LeftOut has every name of the build's asset registry a player can carry or place, to
  add or to refuse; only 16.00 on have it, the others may miss names. The files of 11.11 to
  16.00 were made beside the extractor: 15.21's, 15.50's and 16.00's asset registries, and for 13.00 on each build's file list (13.40 and
  14.10 to 14.30 from the builds around them; 11.11 to 12.61 have only the Consumables of `items.json`).
- `xprates.json`: what a match's score is worth in Commander XP, DefaultGameData's ScoreToXPLinearRate and LinearEnd
  (Cert 0.612901, 1.7.2 0.410644, 2.2 on 4.106437; from 10.10 in DefaultGameDataSTW).
- `xpconning.json`: XP conning, DefaultGameData's XPConningTable rows (1.7.2 ConningTables by total skill points, 11.40
  and 11.50 AccountLevelConning by account level), Low/VeryLow/NoXpConningValue, and for a skill point table
  ConningSPBuckets' YellowMedian and SkillPointItemDef. The committed files were read from 1.7.2's, 11.40's and 11.50's
  paks; every other build's is `{}` (unread: full XP).
- `fabricator.json`: the storm shield fabricator's numbers (OutpostData's FabricatorBuildingData) and each world item's
  quantum goo values (the MCP template's static_disintegration_value and static_fabrication_value).
- `world.json`: zone themes (tile class, valid difficulties), mission generators, their primary missions' MissionTags,
  the mission difficulty rows, the mission alert rows (with their spread rows), from 1.7.2 the alert categories
  (MissionAlertCategories: enum, from 2.2, CL 3841827, the row's CategoryRowName; quota, repeatable) and storm spreads (MissionAlertSpreadDatas), every quest's object path and, when the build defines any, its `Theater.*` gameplay tags
  (`Balance/GameplayTags`; 1.7.2's `Theater.MainProgression`).
- `collectionbook.json`: the collection book's pages (book profile, sections, rewards), sections (slots, rewards),
  slots (allowed item templates, survivor personalities, XP weight row), the slot XP weights, the rarity factor curve
  and the book levels (total XP, rewards). From 4.5 (CL 4159770) also each slot's `purchase` (its PurchaseCosts row),
  `recipes` (those CollectionBookRecipes rows: costs, catalysts; what researching or recruiting the slot's item costs)
  and `unslotCost` (CollectionBookData's UnslotCost, 20 V-Bucks); earlier builds have none of them.
- `inventory.json`: what each skill tree node and account buff adds to the item limits (FortHomebaseSet
  `InventorySizeBonus` for the account vault, `WorldInventorySizeBonus` for the backpack, `StorageInventorySizeBonus`).
- `athena.json`: Battle Royale's, from 1.8 (CL 3724489; empty for earlier builds): its cosmetics (`Athena/Items/Cosmetics`
  without the test characters: class, display name, rarity; an outfit whose hero's specializations wear a back bling built
  in has `backpackParts`, those parts' names, and a back bling its own CharacterParts as `parts`, the link 3.0 (CL 3901517)
  broke when it made 2.5's built-in back blings items of their own; 3.0's contrails, AthenaSkyDiveContrailItemDefinition, are
  cosmetics too; a cosmetic tagged `Cosmetics.Set.*` has that tag's last part as `set`, which the item shop's tool
  groups the tile-less list pages' featured offers by, `tools/itemshop`), the item shop's display assets (`Catalog/DisplayAssets`
  FortMtxOfferData with Battle Royale tile art or, for the emotes, their locker icon, by the cosmetic each shows, matched by name: see `Program.cs`), its quests (`Athena/Items/Quests`, as in `quests.json` plus
  their category and weight), the season levels (AthenaGameData's `SeasonXpLevelsTable`) and the objective stat rows those
  quests count. From 1.11 (CL 3807424, Season 2) AthenaGameData names no season levels table; the levels are the newest
  season's (`Athena/Items/Seasons/AthenaSeason<n>`'s SeasonXpCurve), and `season` holds that season's Battle Pass: its
  number, level and tier counts, storefront, the tiers' Battle Stars (BookXpCurve) and the rewards of each season level
  (SeasonXpScheduleFree) and tier (BookXpScheduleFree, BookXpSchedulePaid) as template ids. A season that names an
  earlier season's curves is passed over: 2.5 (CL 3889387, still Season 2) ships AthenaSeason3 ahead of Season 3, with
  AthenaSeason2's Athena_Season2_XP and _BP and a copy of its schedules; 3.0 (CL 3901517) ships the real one, with
  Athena_Season3_XP and _BP, which is its season. From 3.0 the season also names its challenges, and `season` adds them
  when it does: `challengeSchedulesAlwaysShown` (Season3_Challenge_Schedule, the Battle Pass's weekly challenges),
  `challengeSchedulePaid` when set (unset in 3.0), `firstWinRewards` (SeasonFirstWinRewards: the Paper Parasol) and
  `battlePassLevelOfferId`. `challengeSchedules` (UFortChallengeBundleScheduleDefinition: its CategoryID and bundles, each
  with its UnlockType and UnlockValue) and `challengeBundles` (UFortChallengeBundleItemDefinition: its quests and whether
  each comes with the bundle, CompletionThreshold, CompletionRewards and VisualStyle) hold the schedules the season
  grants, by its tiers' rewards (ChallengeBundleSchedule:season3_tier_2_schedule, _tier_100_) or by name, and their
  bundles. Those bundles' quests (AthenaChallengeBundleQuest) carry `objectiveCompletionCount` when only some of their
  objectives are needed (ObjectiveCompletionCount: 10 of Quest_BR_Land_Locations_Different's 18), and their objectives'
  stat rows are 3.0's own Athena/Items/Quests/AthenaObjectiveStatTable's where ObjectiveStatTable has none. A fresh 2.5
  extraction still matches the committed one file for file. 1.11's emoticons
  (AthenaEmojiItemDefinition) are cosmetics too. `loot` holds Battle Royale's loot tables whole (DefaultGameData's
  `AthenaLootTierData_Client` and `AthenaLootPackages_Client`), by object path, each row with every property in the form
  `UDataTable::CreateTableFromJSONString` reads back (soft object paths as path strings), for the content updates the
  backend serves as `[AssetHotfix]` rows; only 1.11's, 2.1's, 2.2's, 2.3's, 2.4's, 2.4.2's, 2.5's, 3.0's, 3.1's, 3.2's, 3.3's and 3.5.1's overlays carry it so far (2.2's has Season 2's content updates in already; 2.3's
  is 2.2's, the Chug Jug at weight 0; 2.4's has the Chug Jug in and the Minigun at weight 0; 2.4.2's has the Minigun in, in
  a list of its own, and the Suppressed Pistol's cut, but no Crossbow; 2.5's has the Crossbow in a list of its own and its
  notes' Impulse Grenade, vaulted SMG and Medium-ammo Revolver; 3.0's has the Hand Cannon in, Loot_AthenaFloorLoot_11 at
  0.07 and Loot_AthenaTreasure_07 at 0.08, and its notes' pistol changes; 3.1's has its notes' Hunting Rifle,
  WID_Sniper_NoScope_Athena_UC/R_Ore_T03, and drop rate changes in). `shootingModel` holds the weapon stats table Shooting
  Test #1 plays (PlayerPawn_Athena's PrototypeShootingModelPerfectAimWhenTargetingMinSpread, AthenaRangedWeapons_ShootingModel3)
  for the builds that have one, `{table, rows}` in the same import form, object references as their object path and none
  as `"None"`; only 2.4.2's, 2.5's, 3.0's and 3.1's overlays carry it, for the hotfixes that bring 2.4's and 2.4.2's tables to the next
  build's (`src/events/shootingtest.js`). 2.4 ships no
  `Build.version` either: its fourth argument is `4.19.0-3858292+++Fortnite+Release-Cert`, and 2.4.2's
  `4.19.0-3870737+++Fortnite+Release-Next`, and 2.5's `4.20.0-3889387+++Fortnite+Release-2.5`, and 3.0's
  `4.20.0-3901517+++Fortnite+Release-3.0.0`, and 3.1's `4.20.0-3915963+++Fortnite+Release-3.1` (3.1 needed no extractor
  change), and 3.2's `4.20.0-3935073+++Fortnite+Release-3.2` (its only extractor change: the Athena cosmetic `Dev_TestAsset`
  test character is left out like 00_TestAssets; the extraction finds no shooting model in 3.2's PlayerPawn_Athena, so its overlay has
  no `shootingModel`), and 3.3's `4.20.0-3942182+++Fortnite+Release-3.3` (no extractor change; its build folder has no
  `Build.version` either), and 3.5.1's `4.20.0-4000805+++Fortnite+Release-3.5` (its only extractor change: its test gliders,
  DynamicsTestGlider, Glider_ProxyTest and Glider_TestStaticParts, and the debug harvesting tool Pickaxe_ID_zzz_StatDebugger are
  left out like the test characters; its locker's Random entries, CID_Random and the rest, are kept), and 3.5.2's `4.20.0-4008490+++Fortnite+Release-3.5` (no extractor change: its extraction is
  3.5.1's byte for byte, so it has no overlay of its own and plays on `gamedata/4000805`), and 3.6's
  `4.20.0-4019403+++Fortnite+Release-3.6` (two extractor changes: its debug harvesting tool, renamed
  Dev_Test_Pickaxe_StatDebugger, is left out as 3.5's; and its client paks no longer ship most mission infos (48 of the 57
  FortMissionInfo assets its generators name: Gate_Single, DeadDrop, the Survivals... are cooked server-only), so a fifth
  argument, an earlier build's extraction folder (3.5.1's full data: Cert's files with `gamedata/4000805` applied), gives
  `world.json` those missions' tags; the extractor prints how many it took), and 4.0's `4.20.0-4039451+++Fortnite+Release-4.0`
  (a full install with Save the World's paks: every mission info its generators name is in them, so it takes no fifth
  argument; its world.json has 3.6's primary missions' tags exactly, and four more. Three extractor changes: its sprays,
  `AthenaSprayItemDefinition` (`AthenaDance:SPID_*`), are cosmetics; a cosmetic's styles (`ItemVariants`, the package's
  FortCosmetic*Variant exports) are written as `variants`, `[{channel, options, default, unlocked}]` by the tags' last
  part, and its variant tokens (`Athena/Items/CosmeticVariantTokens`, FortVariantTokenType: Carbide's and Omega's
  stages) as `variantTokens`, `{templateId: {cosmetic, channel, variant, giftBox}}`; and its test harvesting tool
  (`Dev_Test_Pickaxe`) and test spray (`SPID_000_TestSpray`) are left out), and 4.1's `4.20.0-4053532+++Fortnite+Release-4.1` with 4.0's full data (Cert's files with `gamedata/4039451`
  applied) as the fifth argument: its DefaultGameData names no `MissionAlerts` or `MissionAlertSpreadDatas` (cooked
  server-only, as 3.6's mission infos), so `world.json`'s `missionAlerts` and `missionAlertSpreads` are the earlier build's,
  whole, and the extractor prints how many it took; without a fifth argument it stops. 4.2's is `4.20.0-4072250+++Fortnite+Release-4.2` with 4.1's full data (Cert's files with
  `gamedata/4053532` applied) as the fifth argument, for the same reason (no extractor change). 4.4.2's is `4.20.0-4132537+++Fortnite+Release-4.4.x` with
  4.2's full data (Cert's files with `gamedata/4072250` applied) as the fifth argument, for the same reason, and the main key
  that FModel's settings already hold for it (its six paks, a Battle Royale only archive: pakchunk0,
  its four splits and pakchunk1; Save the World's data is still in pakchunk0). One extractor change: its MetaRecipes name
  15 item definitions whose packages aren't in those paks ("None"), which are no item. 4.4.0 (CL-4117433) and 4.4.1
  (CL-4127312) aren't extracted (Core has no copy of their paks) and play on 4.4.2's data (`src/gamedata/read.js`). 4.5's
  (CL-4166199) is `4.20.0-4166199+++Fortnite+Release-4.5` with 4.4.2's full data (Cert's files with `gamedata/4132537`
  applied) as the fifth argument, for the same reason, and the main key FModel's settings hold for its build folder (its
  six paks, a Battle Royale only archive like 4.4.2's); no extractor change. The earlier 4.5, CL-4159770, isn't extracted
  (Core has no copy of its paks) and plays on CL-4166199's data. 5.0's (CL-4214610, UE 4.21, Season 5) is
  `4.21.0-4214610+++Fortnite+Release-5.0` (the exe's own build string is ++Fortnite+Release-5.0-CL-4214610; the folder has
  no `Build.version`) with 4.5's full data (Cert's files with `gamedata/4166199` applied) as the fifth argument, for the
  same reason, and the main key FModel's settings hold for its build folder (its six paks, a Battle Royale only archive).
  Four extractor changes: UE 4.21 is mapped (`GAME_UE4_21`); its toys (`AthenaToyItemDefinition`, `AthenaDance:TOY_*`) are
  cosmetics, its test toy (`TOY_000_TestToy`) left out; its challenge bundles replace a quest's `bGrantWithBundle`
  with `QuestUnlockType` (GrantWithBundle, or RequiresBattlePass: the Battle Pass half of each week, written as
  `grantWithBundle` with `requiresBattlePass`) and CompletionThreshold/CompletionRewards with steps,
  `BundleCompletionRewards` [{CompletionCount, Rewards}], written as `completionSteps` [{count, rewards}] (count -1: every
  quest; a NonExportedFakeReward, the Road Trip bundle's Mystery Item, is only shown and left out); and AthenaSeason5 names
  what it gives every player (`SeasonGrantsToEveryone`: Season5_Free_Schedule, written as `season.grantsToEveryone`) and
  what goes at its end (`TokensToRemoveAtSeasonEnd`, written as `season.removedAtSeasonEnd`). 15.20's (CL-15070882) AthenaSeason15 also names
  what an update in the season's middle gives and takes back (`MidSeasonUpdates`, written as `season.midSeasonUpdates`
  [{seasonLevel, bookLevel, seasonPurchased, grants, removals}]; the schedules it grants are extracted). Earlier builds' bundles have
  neither bundle property and their seasons no SeasonGrantsToEveryone; AthenaSeason4 already names
  TokensToRemoveAtSeasonEnd (its schedules), so a fresh 4.x extraction adds `removedAtSeasonEnd` to the committed 4.x
  overlays, which predate it (the schedules it names are the ones its tier rewards give, so nothing reads it differently). The earlier 5.0, CL-4204761, isn't extracted (Core has
  no copy of its paks) and plays on CL-4214610's data. 5.10's (CL-4240749, UE 4.21, Content Update v5.10's build) is
  `4.21.0-4240749+++Fortnite+Release-5.10` (the exe's own build string is ++Fortnite+Release-5.10-CL-4240749; no
  `Build.version`) with 5.0's full data (Cert's files with `gamedata/4214610` applied) as the fifth argument, for the same
  reason, and the main key FModel's settings hold for its build folder (its eight paks, a Battle Royale only archive). One
  extractor change: a challenge schedule naming the event flag it runs with (`EventName`: 5.10's Schedule_Birthday2018_BR,
  EventFlag.Anniversary2018_BR, which no tier gives) carries it as `eventName`, and such event schedules are written with
  the season's, with their bundles. Earlier builds' committed overlays have none. The earlier 5.10, CL-4225813, isn't
  extracted (Core has no copy of its paks; Core-ServerAssets' pak for it is CL-4240749's, byte for byte) and plays on
  CL-4240749's data. 5.21's (CL-4288479, UE 4.21, Update v5.21's build; Core has no 5.20) is
  `4.21.0-4288479+++Fortnite+Release-5.21` (no `Build.version`) with 5.10's full data (Cert's files with
  `gamedata/4240749` applied) as the fifth argument, for the same reason, and the main key FModel's settings hold for its
  build folder (no extractor change). Its install is a full one (Save the World with it); its two small
  `pakchunk0_94AB24604D6F33B1BDF1B4911CABA3FC` paks are encrypted with a key of their own and aren't read. 5.30's
  (CL-4305896, UE 4.21, Update v5.30's build) is `4.21.0-4305896+++Fortnite+Release-5.30` (no `Build.version`) with
  5.21's full data (Cert's files with `gamedata/4288479` applied) as the fifth argument, for the same reason, and the main
  key FModel's settings hold for its build folder (a full install, its seven paks all on that key). One extractor change:
  its FItemAndCount rows (the skill tree's costs, CCNodes; crafting recipes) name their item by `ItemPrimaryAssetId`
  ({PrimaryAssetType, PrimaryAssetName}: Token:HomebasePoints) instead of `ItemDefinition`, which is written as the template
  id the definition would give (`Token:homebasepoints`), and some name neither ("None", no item); its skill tree comes out
  as 5.21's exactly. 5.40's (CL-4352937, UE 4.21, Update v5.40's build; its paks carry Content Update v5.40's and Update
  v5.41's items too) is `4.21.0-4352937+++Fortnite+Release-5.40` (no `Build.version`; the build folder is
  `5.40-CL-4352937\Fortnite`) with 5.30's full data (Cert's files with `gamedata/4305896` applied) as the fifth argument, and
  the main key FModel's settings hold for its build folder (no extractor change). Its install has Save the World, but only
  one of the 57 mission infos its generators name (56 come from the fifth argument) and no MissionAlerts (24 alerts and 4
  storm spreads from it); its `pakchunk1000` is on a key of its own and isn't read. 5.41's (CL-4363240, UE 4.21, Update
  v5.41's build) is `4.21.0-4363240+++Fortnite+Release-5.41` (no `Build.version`; the build folder is
  `5.41-CL-4363240\Fortnite`) with 5.40's full data (Cert's files with `gamedata/4352937` applied) as the fifth argument, and
  the main key FModel's settings hold for its build folder (no extractor change). Its install is a full one: all 57 mission
  infos its generators name are in its paks (the weekly Horde ones now tagged Stat.Mission.Weekly.Horde.WeekA to WeekC), but
  its DefaultGameData still names no MissionAlerts (24 alerts and 4 storm spreads from the fifth argument); its
  `pakchunk1000` is on a key of its own and isn't read. Against 5.40 it adds 7 cosmetics (Valkyrie, Valkyrie Wings and
  Frostwing, Nite Nite, Balloon Llama and Battle Balloon, and Grill Sergeant, which 5.40's readable paks lack), their
  heroes, Battle Royale's loot tables and Season 5's cumulative quests in `season.removedAtSeasonEnd`. 6.00's (CL-4402180,
  UE 4.21, Update v6.00's build, Season 6) is `4.21.0-4402180+++Fortnite+Release-6.00` (no `Build.version`; the build folder
  is `6.00-CL-4402180\Fortnite`) with 5.41's full data (Cert's files with `gamedata/4363240` applied) as the fifth argument,
  and the main key FModel's settings hold for its build folder. A full install: every mission info is in its paks, its
  DefaultGameData still names no MissionAlerts (24 alerts and 4 storm spreads from the fifth argument); its `pakchunk1000`
  and `pakchunk1001` are on keys of their own and aren't read. One extractor change: its pets
  (`AthenaPetCarrierItemDefinition`, a UAthenaBackpackItemDefinition: `AthenaBackpack:PetCarrier_001_Dog` "Bonesy",
  `_002_Chameleon` "Camo", `_003_Dragon` "Scales") and its lobby music (`AthenaMusicPackItemDefinition`,
  `AthenaMusicPack:MusicPack_*`) are cosmetics. AthenaSeason6 has its own Battle Pass (BRSeason6, Season6_Free_Schedule's
  ten weeks, the Hunting Party's Season6_Paid_Schedule, Calamity's and Dire's progressive schedules) on Season 5's level
  and tier curves. Against 5.41 it adds 109 cosmetics (the Season 6 Battle Pass, Airheart, Ludwig and Heidi, Peekaboo, the
  Fortnitemares outfits Epic sold in October...) and drops four (BBID_PurpleBus, BBID_Random, Emoji_Birthday2018, and
  Glider_ID_TBD_ModernMilitaryRed, now Glider_ID_075 "Rotor"); Save the World adds Cram Session's AutumnQuest lines, the
  repeatable Mini-Boss quest, the Ratatat and Lead Sled. 6.01's (CL-4424678, UE 4.21, Update v6.01's build) is
  `4.21.0-4424678+++Fortnite+Release-6.01` (no `Build.version`; the build folder is `6.01-CL-4424678\Fortnite`) with 6.00's
  full data (Cert's files with `gamedata/4402180` applied) as the fifth argument, and the main key FModel's settings hold
  for its build folder (6.00's; no extractor change). A full install: every mission info is in its paks, its
  DefaultGameData still names no MissionAlerts (24 alerts and 4 storm spreads from the fifth argument); its `pakchunk1000`
  and `pakchunk1001` (Dark Bomber and her Dark Bag, each on a key of its own) aren't read. Against 6.00 only four files
  change: `athena.json` (11 cosmetics added: Maximilian and Para-Provisions, which 6.00 kept in its own two keyed paks, Hay
  Man, Straw Ops, Hay Nest, Birdhovel, Field Wraith, Harvester, T-Pose, Dark Glyph and Thunder Crash; the Birthday Bus
  dropped with the three Birthday quests and their ten cake stats; the later stages of two staged Season 6 challenges,
  Quest_BR_Land_Chain_02B to _02E and Quest_BR_Dance_ScavengerHunt_Locations_Chain_01B and _01C, and Quest_BR_Shoot_Target;
  and the loot tables, with the Chiller, TID_Context_Freeze_Athena, in), `characters.json` (the three new outfits' heroes),
  `items.json` (those heroes, two harvesting tools and the Creative Control Panel trap in; 28 items out: Battle Royale's
  Drum Gun, Revolver, Tactical and Suppressed Submachine Guns, Crossbow with its bolts and Explosive Crossbow, Quad
  Launcher, Balloons, falling ceiling trap and six decos named "Air Strike", and two gameplay modifiers; the Freeze
  Trap's floor, wall and ceiling items, which the Chiller places, lose trap.hostile, the Cozy Campfire, Launch Pad and
  Port-a-Fortress gain a tier, the notes' "star ratings to the UI elements of all trap items", and the Shadow Stone goes
  from Uncommon to Epic) and `fabricator.json` (those items' values). Save the World's quests, world and every other file
  are 6.00's. The earlier 6.01, CL-4417689, isn't extracted (Core has no copy of its paks) and plays on CL-4424678's data.
  6.02's (CL-4461277, UE 4.21, Update v6.02's later build) is `4.21.0-4461277+++Fortnite+Release-6.02` (no `Build.version`;
  the build folder is `6.02-CL-4461277\Fortnite`) with 6.01's full data (Cert's files with `gamedata/4424678` applied) as
  the fifth argument, and the main key FModel's settings hold for its build folder (6.01's). A full install: every mission
  info is in its paks, its DefaultGameData still names no MissionAlerts (24 alerts and 4 storm spreads from the fifth
  argument); its `pakchunk1000` is on a key of its own that neither FModel's settings nor the published keychain has, and
  isn't read (13 of its 14 paks mount, 337,735 files). One extractor change: the challenge schedules of category `Styles`
  (an outfit's own challenges, which no season's tier gives: 5.30's `BundleSchedule_Styles_Tomatohead` and 6.02's
  `BundleSchedule_Styles_SkullTrooper`) are written with their bundles, beside the season's and the events'; 5.30's to
  6.00's committed overlays predate it and have none (6.01's did too, until it was extracted again: below). Against 6.01 as
  it then was five files change: `athena.json` (20 cosmetics added:
  Dark Bomber and her Dark Bag, which 6.01 kept in its keyed paks, Skull Ranger, Skull Sickle and Crypt Cruiser, Plague,
  Scourge, Dismal Cape, Arcanum, Herald's Wand and Lamplight, Hollowhead, Mouldering Cloak and Carver, Jack Gourdon,
  Bullseye, and the emotes Electro Swing, Headbanger, Behold! and Sprinkler; the Skull Trooper's and the Ghost Portal's
  styles, with their two tokens, VTID_052 and VTID_053; nine quests, the Skull Trooper Challenges' five and the later
  stages of week 3's Quest_BR_Visit_TwoNamedLocs_Chain_01; week 3's doorbells swapped for Quest_BR_Eliminate_Trap, the
  tomato challenge on a stat of its own, hit_player_with_tomato_toy, and the timed trials down from five to three; every
  daily challenge's hidden Token:Athena_DailyChallenge_Token, a token with no item definition in the paks; the two
  `Styles` schedules and their bundles; and the loot tables with the Quad Launcher,
  WID_Launcher_Military_Athena_VR/SR_Ore_T03, in the chest, supply drop and vending machine rocket lists), `characters.json`
  and `items.json` (the seven new outfits' heroes, three harvesting tools, the Quad Launcher's two items and the three
  Suppressed Submachine Guns, WID_Pistol_AutoHeavySuppressed_Athena_*, back in the paks, their seven loot rows at weight 0
  as in 6.01),
  `fabricator.json` (those weapons' values) and `world.json` (one mission generator, MissionGen_AthenaEvent23, High
  Explosives'). Save the World's quests and every other file are 6.01's. The earlier 6.02, CL-4442095, isn't extracted
  (Core has no copy of its paks) and plays on CL-4461277's data. Two later extractor changes, with 6.02 extracted again
  (only `athena.json` differs, by these): a challenge schedule whose `CleanUpOnBundleCompletion` is set carries
  `cleanUpOnBundleCompletion` (Schedule_LTM_Heist, Season 6's ProgressiveA and B and the two `Styles` schedules), and a
  bundle's completion reward that names the gift box it comes in (`GiftBoxToUse`) carries its template id as `giftBox`
  (`GiftBox:gb_challengecomplete`: each Season 6 week's season XP at four challenges, Calamity's and Dire's rewards, the
  Ghost Portal and Tomatohead's Crown); 6.00's and earlier committed overlays predate both. Two more for Core-Backend #334,
  with 6.01 and 6.02 extracted again. The seasons before the build's are still in its files (6.02 has AthenaSeason3 to 5
  beside AthenaSeason6), and a challenge schedule such a season's rewards give that its `TokensToRemoveAtSeasonEnd` doesn't
  name isn't taken at that season's end: it is written with the build's own schedules, its bundles with it, and carries
  `keptPastSeason`, the season that gave it. In 6.01 and 6.02 that is `season5_progressivea_schedule` ("Drift Challenges", a
  hidden reward of AthenaSeason5's tier 1 Battle Pass rewards) and `season5_progressiveb_schedule` ("Ragnarok Challenges",
  tier 100's), both `cleanUpOnBundleCompletion`; AthenaSeason3 and AthenaSeason4 name every schedule they give (Carbide's
  bundle is in Season4_Challenge_Schedule, Omega's is Season4_ProgressiveB_Schedule), so none of theirs is kept. A season
  that names no `TokensToRemoveAtSeasonEnd` is passed over. And Core's own pak in a build's Paks folder
  (`pakchunkCoreServerAssets-WindowsClient_P.pak`, the server assets Core-Launcher installs) isn't the build's data and isn't
  read: with it 6.01's folder gave doubled files and no display assets. Against the committed overlays only `athena.json`
  differs: 6.02's by the two kept schedules and their bundles, 6.01's by those and by what the two changes before it keep,
  which its overlay predated (`bundleschedule_styles_tomatohead` and its bundle, `cleanUpOnBundleCompletion` and `giftBox`).
  6.00's and Season 5's overlays aren't refreshed (their paks aren't at hand), so they keep no earlier season's schedule.
  6.10's (CL-4480234, UE 4.21, the latest of Update v6.10's three builds) is `4.21.0-4480234+++Fortnite+Release-6.10` (no
  `Build.version`; the build folder is `6.10-CL-4480234\Fortnite`) with 6.02's full data (Cert's files with
  `gamedata/4461277` applied) as the fifth argument, and the main key FModel's settings hold for its build folder; no
  extractor change. A full install with Save the World, and all of its 8 paks mount (263,299 files: it has no keyed pak
  and none of 6.02's leftover language paks); its DefaultGameData still names no MissionAlerts (24 alerts and 4 storm
  spreads from the fifth argument). Against 6.02 nine files change: `athena.json` (13 cosmetics added: Guan Yu with
  Loyal Shield, Guandao and Divine Dragon, Spider Knight and Arachne with Spider Shield, Long Legs, Web Breaker and
  Hatchling, Moonrise, the Onesie outfit and the Fortnite Birthday! emoticon; 29 quests, weeks 4 to 7 of Season 6's
  challenges as Epic ran them, with their staged chains, and Quest_BR_Styles_SkullTrooper_GainXP, which no bundle names;
  those four weeks' bundles; the Skull Trooper Challenges eased to 300 damage and 6 chests in a single match; Hunting
  Party's fourth banner, BRSeason06Tattered, where 6.02 still named Season 5's crown; 28 objective stats; and the loot
  tables with new weights: the Quad Launcher's 0.61 and 0.085 to 0.3 and 0.1, the Grenade Launcher's 1.5 to 0.6), `items.json`,
  `characters.json`, `fabricator.json` and `upgrades.json` (the four new outfits' heroes, three harvesting tools, the Rat
  King, SID_Assault_RatRod_Slug_SR, with its weapons and recipes, the daily challenge token, Token:Athena_DailyChallenge_
  Token, an item now, the Player Jump Pads out of the armory's count, and two melee perks gone), `alterations.json` (the Rat King's and the
  Halloween weapons' explicit perk loadouts), `quests.json` and `objectivestats.json` (the Beta Storm's ten quests,
  NewMissionIntro_RtDRedux_1 to _10, and Canny Valley's reactive stats) and `world.json` (MissionAlertCategories gains
  NewMissionIntroductionCategory, quota 5; the Athena generators of Blitz, MissionGen_AthenaEvent36, 37 and 8; and
  Fortnitemares 2017's Hexsylvania is gone from the paks: eight mission generators, five primary missions and the four
  BP_ZT_TRV_HF zone themes). The Quadcrasher is in no table: the map places it (Athena/DrivableVehicles/Athena_QuadSpawner).
  The two earlier 6.10s, CL-4464155 and CL-4476098, aren't extracted (Core has no copy of their paks) and play on
  CL-4480234's data.
  6.20's (CL-4497486, UE 4.21, Update v6.20's build, its one changelist) is `4.21.0-4497486+++Fortnite+Release-6.20` (no
  `Build.version`; the build folder is `6.20-CL-4497486\Fortnite`) with 6.10's full data (Cert's files with
  `gamedata/4480234` applied) as the fifth argument, and the main key FModel's settings hold for its build folder. A full
  install with Save the World, 14 paks; its DefaultGameData still names no MissionAlerts (24 alerts and 4 storm spreads from
  the fifth argument). Two extractor changes. A pak on a key of its own is read when the backend's own keychain
  (`src/store/keychain.json`, what the storefront's keychain route serves the client) has its key: 6.20's `pakchunk1000`,
  Bunnymoon (CID_255_Athena_Commando_F_HalloweenBunny), which the client mounts with that key at login; a pak whose key
  isn't there stays unread, and nothing of a key is printed. And 6.20 gives the outfits' schedules CategoryIDs of their
  own (`Styles_SkullTrooper`, `Styles_Tomatohead`), which are kept as `Styles` was. Earlier overlays aren't refreshed (a
  fresh extraction of a build whose keyed pak is in the keychain, 6.01's Dark Bomber, would now read it). Against 6.10
  twelve files change: `athena.json` (37 cosmetics: Fortnitemares' Deadfire with Shackled Stone, Dark Shard and Dark
  Engine, Sanctum and Coven Cape, Dante, Rosa, Calavera, Spirit Cape, Spirit and Six String Striker, Brainiac, Bunnymoon,
  Patch Patroller, Summit Striker, Frostbite, the Halloween Bus, the Fortnitemares Challenges' Fiery, Deadfire spray and
  Virulent Flames, the Season 6 level 100 emoticon and spray, emotes...; the Onesie gone; Musha's and Hime's styles all
  start unlocked; the Fortnitemares Challenges, `schedule_fortnitemares` (EventName EventFlag.LTM_Fortnitemares, Part 1
  with the schedule and Parts 2 to 4 at DaysSinceEventStart 32, 34 and 36) with its four bundles, 26 quests and 70
  objective stats, all in context Athena.Playlist.Deimos; level 100's new rewards; the loot tables with the Six Shooter,
  WID_Pistol_Revolver_SingleAction_Athena_UC/R/VR, the Fiend Hunter Crossbow, WID_Special_FiendHunter_Athena_VR_Ore_T03,
  and the Port-A playsets' grenades), `items.json`, `characters.json`, `cardpacks.json`, `fabricator.json`, `upgrades.json`
  and `alterations.json` (Quickdraw Calamity, Skull Ranger Ramirez and Brainiac Jonesy, the Rat Rod set with its recipes,
  the Halloween choice packs, the new outfits' heroes), `collectionbook.json` (PageSpecial_RatRod_Weapons and _Crystal),
  `world.json` (Hexsylvania back: the four BP_ZT_TRV_HF zone themes, now under ZoneThemes/Spooky, its generators and
  primary missions, WM_PinHalloween and the NoMinRating difficulties), `quests.json` and `objectivestats.json` (the
  repeatable Mini-Boss quest pays 50 Gold, reactivequest_gathercollect_halloween_2 no longer starts HalloweenQuest_2017_
  Hidden_3, Canny Valley's pamphlets and exploration stat) and `banners.json`.
  6.21's (CL-4526925, UE 4.21, Update v6.21's build, its one changelist) is `4.21.0-4526925+++Fortnite+Release-6.21` (no
  `Build.version`; the build folder is `6.21-CL-4526925\Fortnite`) with 6.20's full data (Cert's files with
  `gamedata/4497486` applied) as the fifth argument, and the main key FModel's settings hold for its build folder; no
  extractor change. Its install has 6 paks, pakchunk0 and its s1 to s5 (219,974 files): no pakchunk1 or pakchunk1_s1
  (Save the World's mission maps and tiles, 62 of 63 primary missions' FortMissionInfo: their tags come from the fifth
  argument), no keyed pak (6.20's Bunnymoon is in pakchunk0 now) and no language paks, and no Core server-assets pak in
  its folder. Its DefaultGameData still names no MissionAlerts (24 alerts and 4 storm spreads from the fifth argument).
  Against 6.20 nine files change: `athena.json` (27 cosmetics: Shogun with Bladed Wings, Kabuto and Jawblade, Spooky Team
  Leader with Goodie Gourd, Reflex and Instinct with Response Unit, Reaction Tank, Pivot and Angular Axe, Ruckus and Mayhem
  with Spike Chamber, Puncture Pack, Junkjet and Splinterstrike, Growler and Flapjackie with Woofs, Nibbles, Poofy Parasail
  and Jackspammer, Yee-Haw!, Lil' Kev and Crazy Feet; 18 display assets, Cloaked Star's among them; the Lil' Kev challenges,
  `schedule_ltm_lilkevin` (EventName EventFlag.LTM_LilKevin) with its bundle and three quests; the Fortnitemares bundles'
  rewards in GB_FortnitemaresChallenges and quest_fnm_completequests counting the tokens held (HasItem); Season 6's weeks 6
  and 7 with one challenge each changed; three objective stats (complete_athena_deimos, outlive_athena_deimos,
  killingblow_athena_player_rarity_grey) and six changed; the loot tables with the Balloons in the gadget, chest, vending machine
  and supply drop lists, and new weights for the rocket and vending machine rows and two floor loot and chest tiers),
  `items.json`, `characters.json`, `cardpacks.json`, `fabricator.json`, `upgrades.json` and `alterations.json` (Dim Mak
  Igor, HID_Ninja_018, and Fortnitemares Part 2's two heroes, HID_Ninja_019 and HID_Outlander_018; the Candy Corn LMG and the
  Halloween hand cannon with their recipes; the Perk Caches, Cache_Perk_UC/R/VR/SR_Pickup and their CacheRoll_PerkMaterials
  packs; the Balloons; the new outfits' heroes and harvesting tools; the Oil Slick Trap gone), `quests.json` (Kill Vlad and
  two Hexsylvania fetch quests lose their visible rewards), `world.json` (MissionGen_AthenaEvent47 to 49 gone: the Deimos
  playlists use MissionGen_Athena); `banners.json`, `collectionbook.json` and the rest are 6.20's.
  6.22's (CL-4543176, UE 4.21, Update v6.22's build, its one changelist) is `4.21.0-4543176+++Fortnite+Release-6.22` (no
  `Build.version`; the build folder is `6.22-CL-4543176\Fortnite`) with 6.21's full data (Cert's files with
  `gamedata/4526925` applied) as the fifth argument, and the main key FModel's settings hold for its build folder; no
  extractor change. A full install again: 13 paks (356,175 files), pakchunk0 and its s1 to s5, pakchunk1 and pakchunk1_s1
  (Save the World's mission maps and tiles) and the language paks 2, 5, 7, 8 and 9; no keyed pak and no Core server-assets
  pak in its folder. Its DefaultGameData still names no MissionAlerts (24 alerts and 4 storm spreads from the fifth
  argument). Against 6.21 eight files change: `athena.json` (19 cosmetics: the NFL outfits End Zone, Gridiron, Spike, Strong
  Guard, Blitz, Rush, Interceptor and Juke, the referees Whistle Warrior and Striped Soldier, Upright Axe, Golden Pigskin,
  First Downer, Touchdown, Spike It and Denied, A.I.M. with E.L.I.M. and A.X.E.; 14 display assets; Season 6's cumulative
  challenges give A.I.M. and E.L.I.M. at seven; week 7's elimination quest swapped for the single-match damage chain;
  the Korean PC bang quests, quest_br_pcb_bundle1_*, which no schedule grants; nine objective stats; the loot tables with
  the Heavy Assault Rifle, WID_Assault_Heavy_Athena_R/VR/SR_Ore_T03, in floor loot, vending machines and supply drops and
  other rows' weights changed), `items.json`, `characters.json` and `fabricator.json` (the new outfits' heroes and
  harvesting tools, the Heavy Assault Rifle, two PC bang tokens; Deco_Butterfly gone), `alterations.json` (the Candy Corn
  LMG's slot loadout), `quests.json` (Fortnitemares Part 2's rewards: HalloweenQuest_KillVlad's Sanguine Dusk,
  HID_Outlander_018, and the fetch quests' Candy, Candy Corn LMG schematic and choice of heroes), `objectivestats.json` and
  `world.json` (MissionGen_AthenaEvent8, 36 and 37 gone); the rest are 6.21's.
  6.30's (CL-4573096, UE 4.21; its files are dated 19 November 2018, the eve of Content Update v6.30, whose Wild West
  playlists and Dynamite are in its paks) is `4.21.0-4573096+++Fortnite+Release-6.30` (no `Build.version`; the build
  folder is `6.30-CL-4573096\Fortnite`) with 6.22's full data (Cert's files with `gamedata/4543176` applied) as the fifth
  argument, and the main key FModel's settings hold for its build folder. Its install has 9 paks (230,489 files): pakchunk0
  and its s1 to s6, and pakchunk1000 and 1001, on keys of their own that the backend's keychain has; no pakchunk1 (62 of 63
  primary missions' tags come from the fifth argument), no language paks, no Core server-assets pak in its folder. Its
  DefaultGameData still names no MissionAlerts (24 alerts and 4 storm spreads from the fifth argument). Three extractor
  changes, for Update v6.30's Save the World front end:
  - its homebase manager (CommandConsole_Manager) names no HomebaseNodeDataTable or HomebaseNodePageDataTable: the skill
    and research trees are gone. Its nodes are items, the FortHomebaseNodeItemDefinition assets of Items/HomebaseNodes
    (`HomebaseNode:<asset>`, DefaultGame.ini's new HomebaseNode asset type): the Upgrades page's SkillTree_* (Utility and
    Gadget), the quests' QuestReward_* and the account levels' CommanderLevel_RPCollection (Hidden), StartNode_CommandCenter.
    Each has LevelData, one FHomebaseNodeLevelData per level. `homebasenodes.json` writes each node's first level as a skill
    tree row was (`tags`, `cost`, `squadSlots`: what owning the node gives) and, for these nodes only, `displayType`
    (EHomebaseNodeType; unset is Gadget) and `levels`, each {minCommanderLevel, cost, effects, tags, squadSlots,
    abilityKit}; `pages` is empty. `research.json`'s and `inventory.json`'s node sums are their first level's. Its effect
    rows are CommandConsole_GEImporter_NewSkillTree.
  - the Research page's ResearchSystemUpgradesTable (Research/ResearchSystem, a curve table) is `research.json`'s `stats`:
    each FORT stat's cost, personal and team bonus and their cumulative sums by level (fortitude_cost...).
  - the account levels are Balance/DataTables/AccountLevels (DefaultGameData XPAccountLevelsTable; XPAccountLevels is gone),
    FortLevelUpDataV2 rows whose Rewards are template ids: `accountlevels.json`'s `rewards` are {templateId, quantity} on
    6.30 ({asset, quantity} before); FORT stats (Stat:fortitude...), Upgrade Points, schematics, survivors, heroes, nodes.
    And FortStatItemDefinition (`Stat:`) and FortCampaignHeroLoadoutItemDefinition (`CampaignHeroLoadout:`) are account
    items.
  Against 6.22 eighteen files change: `athena.json` (27 cosmetics: Castor and Elmira with Spellbinder, Tome Pouch,
  Spellslinger, Magic Wings and Llamacadabra, Maki Master with Shrimpy, Taro and Nara with Trusty Tusks, White Fang,
  Gatekeeper and Flying Carp, Tender Defender with Hatchback, Scrambler and Flappy Flyer, Riot, Night Slicer, Bombastic,
  Knee Slapper, Time Out, Hot Marat, Hyper and the Disco Baller spray; none gone; 16 display assets; Season 6's weeks 8 to
  10; 30 quests and 49 objective stats; the loot tables with the Mounted Turret, TID_Floor_MountedTurret_Athena, in the
  traps, Legendary vending machines and supply drops, and the Dynamite, Athena_TNT, at weight 0), `items.json` and
  `characters.json` (the HomebaseNode and Stat items, the respec tokens Token:research_respec and upgrades_respec, the
  Last Word revolver, the Mounted Turret, the new outfits' heroes and harvesting tools, the trainers' survivors
  Worker:nid_trainer_*, Refuel the Homebase's items), `homebasenodes.json`, `research.json`, `inventory.json` and
  `accountlevels.json` (above), `quests.json` and `objectivestats.json` (the reworked Stonewood and Plankerton questlines
  with their tutorials, Canny Valley's new quests), `collectionbook.json` (levels to 500, reworked rewards), `world.json`
  (Plank Harbor, Build Off! and Refuel the Homebase), `squads.json` (Squad_Combat_NewHeroSquad and
  Squad_Defender_MissionDefender; three defender squads gone), `upgrades.json`, `expeditions.json`, `alterations.json`,
  `banners.json`, `cardpacks.json` and `fabricator.json`; the rest are 6.22's.
  6.31's (CL-4573279, UE 4.21) is `4.21.0-4573279+++Fortnite+Release-6.31` (no `Build.version`; the build folder is
  `6.31-CL-4573279\6.31-CL-4573279\Fortnite`) with 6.30's full data (Cert's files with `gamedata/4573096` applied) as the
  fifth argument, and the main key FModel's settings hold for its build folder; no extractor change. A full install again:
  15 paks (391,675 files), pakchunk0 and its s1 to s6, pakchunk1 and pakchunk1_s1, the language paks 2, 5, 7, 8 and 9, and
  the keyed pakchunk1000 (the backend's keychain has its key); no pakchunk1001. Its DefaultGameData still names no
  MissionAlerts (24 alerts and 4 storm spreads from the fifth argument). Against 6.30 eight files change: `athena.json`
  (13 cosmetics: Longshot and Insight with Scope Satchel and Sight Sling, Mothmando with Wingback, Lamp and Flutterbug,
  Mime Time, Phone It In, Scorecard, Showstopper and the Llamalaxy spray; none gone; 5 display assets; week 10's bundle
  and its 15 quests, 13 objective stats; the loot packages with the Epic and Legendary Pump Shotgun,
  WID_Shotgun_Standard_Athena_VR/SR_Ore_T03, in floor loot, vending machines and supply drops, the Double Barrel out of
  floor loot and Stink Bombs in supply drops), `items.json`, `characters.json` and `fabricator.json` (the new outfits'
  heroes and harvesting tool, the Pump Shotguns, Shock Trooper Carlos HID_Commando_019, the Six Feet Under shovel
  WID/SID_Blunt_Shovel_Halloween, Stabilize the Rift's items), `upgrades.json` (the shovel's crafting recipes),
  `quests.json` and `objectivestats.json` (Canny Valley Act 2: 21 quests, the medbot objectives), and `world.json` (the
  Ghost Town zones BP_ZT_GhostTown_A and _B, the Stabilize the Rift landmark and its generator, and four primary missions'
  tags 6.30's paks lacked); the other thirteen are 6.30's, byte for byte.
  7.00's (CL-4629139, Update v7.00, Season 7) is `4.22.0-4629139+++Fortnite+Release-7.00` (no `Build.version`; the
  build folder is `7.00-CL-4629139\7.00-Cl-4629139\Fortnite`) with 6.31's full data (Cert's files with `gamedata/4573279`
  applied) as the fifth argument, and the main key FModel's settings hold for its build folder. A full install: 16 paks
  (407,616 files read for the flag scan), pakchunk0 and its s1 to s6, pakchunk1 and pakchunk1_s1, the language paks 2, 5, 7,
  8 and 9, and the keyed pakchunk1000 and 1001 (the backend's keychain has both keys). Its DefaultGameData still names no
  MissionAlerts (24 alerts and 4 storm spreads from the fifth argument). Three extractor changes:
  - UE 4.22 is mapped (`GAME_UE4_22`): 7.00's FEngineVersion is 4.22 (its exe stores major 4, minor 22: `mov
    dword_5749660, 160004h`), and its curve tables are 4.22's; read as 4.21 the Research page's stats
    (ResearchSystemUpgradesTable) and the upgrades' `levelCosts`, `ratings` and `recycleXp` came out empty, with no error.
  - its wraps (`AthenaItemWrapDefinition`, `AthenaItemWrap:Wrap_*`, Athena/Items/Cosmetics/ItemWraps) are cosmetics:
    the Battle Pass's six and Wrap_Random, the locker's Random entry.
  - Core-Launcher's config pak in a build's Paks folder (`pakchunkCoreConfig-WindowsClient_P.pak`, the purchase page's
    NoRedist config, which 7.00's folder holds) is Core's, as the server-assets pak is, and isn't read.
  Against 6.31 eleven files change: `athena.json` (113 cosmetics, none gone: Season 7's Battle Pass (Zenith, Lynx, Sgt.
  Winter, Powder, Trog, Onesie, The Ice King, the pets Hamirez and Remus, the wraps, Festive and Twist...), its free tiers,
  the shop's Waypoint, Cloudbreaker, Wingtip and Slushy Soldier, the Snowfall umbrella (Umbrella_Season_07), the Season 7
  level 100 emoticon and spray; AthenaSeason7 (100 levels and tiers on its own level curve and Season 6's tier curve,
  BRSeason7, tier offer 64A3020B..., Season7_Free_Schedule's ten weeks for everyone, Season7_Paid_Schedule's Snowfall
  cumulative bundle, Zenith's and Lynx's progressive challenges, Sgt. Winter's at tier 23 and The Ice King's at 100, the
  last three `cleanUpOnBundleCompletion`); and the loot tables), `banners.json` (22 Season 7 icons), `items.json`,
  `characters.json`, `fabricator.json`, `cardpacks.json`, `alterations.json` and `upgrades.json` (the outfits' heroes,
  Creative's devices and playsets as traps and weapons, the Legendary Troll Stash Llama for Snowflake Tickets,
  CardPack_Jackpot_Winter2018_Tickets, Steel Wool Anthony HID_Outlander_024, HID_Constructor_020, HID_Constructor_019's
  Epic versions gone), `quests.json` and `objectivestats.json` (Canny Valley Act 3's boss fight, the Storm King's e-mail and two
  hidden video quests: the act's other quests were 6.31's already) and `world.json` (Act 3's landmarks, MissionGen_DeployTheProbe
  in BP_ZT_Desert_DeployProbe and MissionGen_VindermanMansion in BP_ZT_TheGrasslands_Mansion, the Dudebro test zone and
  its alert category, the Endless zones' rows); the other nine are 6.31's, byte for byte. Its Creative item classes
  (FortCreativeRealEstatePlotItemDefinition, FortPlaysetItemDefinition: the creative profile's) have no profile type here
  yet and are skipped.
  7.10's (CL-4667333, Update v7.10, Season 7; 7.01 isn't extracted, Core has no copy of its paks) is
  `4.22.0-4667333+++Fortnite+Release-7.10` (no `Build.version`; the build folder is `7.10-CL-4667333\7.10`) with 7.00's full
  data (Cert's files with `gamedata/4629139` applied) as the fifth argument, and the main key FModel's settings hold for
  its build folder. Its install has 26 paks (341,138 files): pakchunk0 and its s1 to s7, pakchunk1 and pakchunk1_s1, and the
  keyed pakchunk1000 to 1015, all read on the backend's keychain but pakchunk1000, whose key it hasn't (its cosmetics, the
  Gingerbread outfits among them, aren't in the data); no language paks. Its DefaultGameData still names no MissionAlerts (24
  alerts and 4 storm spreads from the fifth argument). One extractor change: a challenge bundle's quest that comes
  `DaysFromEventStart` (EChallengeBundleQuestUnlockType; QuestBundle_14DaysOfFortnite's thirteen after its first) carries
  `unlockType` and `unlockValue`, and a quest that names its own gift box (its QuestInfo's GiftBoxToUse, GB_14DaysofFortnite)
  carries `giftBox`; only 7.10's 14 Days bundle has either, and earlier overlays aren't refreshed. Against 7.00 twelve files
  change: `athena.json` (74 cosmetics, none gone: Krampus, Crackabella, Sugarplum, Grimbles, Glimmer, Fishstick, DJ Bop, Disco
  Diva, Tinseltoes, Red-nosed Ranger, Snowfoot, Maven, Ark, Paradox and Lace, Cloaked Shadow, the Winter Bus, the Candy Cane
  and Disco wraps and the 14 Days' rewards; 37 display assets; Schedule_14DaysOfFortnite (EventName
  EventFlag.LTM_14DaysOfFortnite, CategoryID 14DoF) and its bundle; Season 7's weeks 3 to 6 with their own challenges, 51
  quests and 175 objective stats; the loot tables), `banners.json` (10 icons), `items.json`, `characters.json`,
  `cardpacks.json`, `fabricator.json`, `alterations.json`, `upgrades.json` and `collectionbook.json` (the Medieval weapons, the
  Winter Llama and its banners, Frostnite's heroes and weapons, the Cocoa .45, the new outfits' heroes), `quests.json` and
  `objectivestats.json` (Save the World's 14 Days quests, WinterQuest_2018_*) and `world.json` (Frostnite, the Endless mode:
  BP_ZT_Endless_Winter, MissionGen_Endless and its challenge variants, their primary missions; BP_ZT_Celebrate and
  MissionGen_CelebrateNewYear2018); the other eight are 7.00's, byte for byte. 7.10's Creative plots (Arctic_Medium,
  TheBlock_Season7) are FortCreativeRealEstatePlotItemDefinitions, still skipped.
  7.20's (CL-4727874, Update v7.20, Season 7) is `4.22.0-4727874+++Fortnite+Release-7.20` (no `Build.version`; the build
  folder is `7.20-CL-4727874\7.20-CL-4727874\Fortnite`) with 7.10's full data as the fifth argument, and the main key
  FModel's settings hold for its build folder. Its install has 14 paks (268,532 files) besides Core-Launcher's: pakchunk0
  and its s1 to s7 and the keyed pakchunk1000 to 1005, all read on the backend's keychain but pakchunk1001 and 1003, whose
  keys it hasn't; no pakchunk1 and no language paks. 79 of its 80 primary missions' tags come from the fifth argument (their FortMissionInfo
  isn't in these paks). One extractor change: 7.20 makes the daily challenges `UAthenaDailyQuestDefinition`, a
  FortQuestItemDefinition whose constructor sets what their assets set before (QuestType AthenaDailyQuest, 500 Season XP
  and 5 Battle Stars, the hidden Token:athena_dailychallenge_token; 7.20's exe), so the assets carry none of it: they are
  read as quests, and what an asset leaves out is the constructor's. Without it 7.20 had no dailies. Its Battle Pass
  quests no longer name a quest category or a weight (both gone from the assets). Against 7.10 twelve files change:
  `athena.json` (39 cosmetics, the TBD Nautilus glider gone: Malcore, The Ice Queen, Jaeger, Fyra, Tech Ops, Volley Girl,
  Snowstrike, Verge, Cobalt, Cabbie, the Deep Sea Destroyer and Dominator, their gear, the Blue Metallic and Hot & Cold wraps;
  25 display assets; Schedule_WinterDeimos, the Ice Storm Challenges (EventName EventFlag.LTM_WinterDeimos, CategoryID
  FNWD), and its bundle, whose later quests come DaysFromEventStart; Season 7's weeks 7 to 10 with their own challenges; the
  Battle Pass dailies, Athena_BattlePass_*, gone from the paks; the loot tables), `banners.json`, `items.json`,
  `characters.json`, `cardpacks.json`, `fabricator.json`, `alterations.json` and `upgrades.json` (the Scoped Revolver,
  the Sneaky Snowman, the medieval sword SID_Edged_Sword_Medieval, three new hero sets HID_*_023 and the new outfits'
  heroes, Frostnite's banner card packs, Creative's Farmstead prefabs and Elimination Zone; the medieval sniper rifle and
  the snowball launcher gone), `homebasenodes.json`, `quests.json`, `objectivestats.json` and `world.json` (the Endgame
  and Endless Endgame zones up to Power Level 128); the other eight are 7.10's, byte for byte. Its Frosty Fortress
  (Arctic_Competitive_Medium1) is a FortCreativeRealEstatePlotItemDefinition, still skipped.
  7.30's (CL-4834550, Update v7.30, Season 7) is `4.22.0-4834550+++Fortnite+Release-7.30` (no `Build.version`; the build
  folder is `windows-7.30.30`; the exe's own build string is ++Fortnite+Release-7.30-CL-4834550) with 7.20's full data
  (Cert's files with `gamedata/4727874` applied) as the fifth argument, and the main key FModel's settings hold for its
  build folder. A full install again: 24 paks (465,234 files) besides Core-Launcher's, pakchunk0 and its s1 to s7,
  pakchunk1 and pakchunk1_s1, the language paks 2, 5, 7, 8 and 9 and the keyed pakchunk1000 to 1008, all read on the
  backend's keychain but pakchunk1000, 1003 and 1006, whose keys it hasn't. Every primary mission's tags are in these paks;
  its mission alerts are still the fifth argument's. No extractor change. Against 7.20 thirteen files change:
  `athena.json` (30 cosmetics: Marshmello and his gear, The Prisoner and Padlock, Firewalker, Kitbash and Sparkplug and
  their back blings, Honor Guard, the emotes Glowsticks, Bobbin', Air Horn and Marsh Walk, the Pigskin toy, the Nautilus
  and Extra Cheese gliders; Jumpshot and Triple Threat under new ids, CID_136_Athena_Commando_M_StreetBasketball and
  CID_137_Athena_Commando_F_StreetBasketball, which 7.30's DefaultGame.ini redirects the old ones to; the Fourth Down set's
  two Super Bowl styles; 16 display assets; Schedule_Festivus, the Showtime Challenges (EventName EventFlag.LTE_Festivus,
  CategoryID Festivus), and its bundle; BundleSchedule_Styles_CupidDark, whose outfit isn't in the paks read; the Prisoner
  as the Season 7 weekly challenges' reward with its stage quests and variant tokens; the loot tables), `banners.json`,
  `items.json`, `characters.json`, `cardpacks.json`, `fabricator.json`, `alterations.json`, `collectionbook.json` and
  `upgrades.json` (the Chiller Grenade, the new outfits' heroes, a new outlander hero set (HID_Outlander_022), the Lunar Llama's card packs,
  the medieval explosive and Halloween sword schematics, Creative's arctic and disco galleries, its barrier devices and
  wall and ceiling elimination zones), `homebasenodes.json` (three hero loadout nodes), `quests.json`, `objectivestats.json` and
  `world.json` (Frostnite's weeks 5 and 6 challenge quests); the other seven are 7.20's, byte for byte.
  7.40's (CL-5046157, Update v7.40, the last build of Season 7) is `4.22.0-5046157+++Fortnite+Release-7.40` (no
  `Build.version`; the build folder is `windows-7.40.40`; the exe's own build string is ++Fortnite+Release-7.40-CL-5046157)
  with 7.30's full data (Cert's files with `gamedata/4834550` applied) as the fifth argument, and the main key FModel's
  settings hold for its build folder. A full install: 20 paks besides Core-Launcher's, pakchunk0 and its s1 to s7, pakchunk1
  and pakchunk1_s1, the language paks 2, 5, 7, 8 and 9 and the keyed pakchunk1000 to 1004, read on the backend's keychain
  but pakchunk1000, 1001 and 1002, whose keys it hasn't. Its mission alerts are still the fifth argument's. No extractor
  change. Against 7.30 twelve files change: `athena.json` (34 cosmetics: Skully and the Skully Splitter, Heartbreaker and
  Chocollama, Lil Whip, Revolt and Rebel, the Fallen Love Ranger and Fallen Wings, the Heartspan glider, the Cuddle Paw,
  the Valentine, Sprinkles, Chromatic and Cuddle Hearts wraps, the emotes Overdrive, Daydream and Jamboree, the five Share
  The Love sprays and the Overtime Challenges' True Form and Season 7 loading screens; Bob What and Mary Bobbins, two
  emoticons of 7.30's, gone; the Vines contrail named; styles for The Ice Queen, the Yeti, Durrr Burger PJs and the Snowboard
  outfit; 19 display assets; Season7_OT_Schedule, the Overtime Challenges (EventName EventFlag.LTE_S7_OverTime, CategoryID
  S7_Overtime), and its bundle, whose later quests come DaysFromEventStart; BundleSchedule_Styles_IceQueen and
  _SkullBrite with their bundles and 14 variant tokens; the Dark Love Ranger bundle's visual style and gift boxes; the loot
  tables), `banners.json` (the Overtime and Ice Queen completion icons and seven Save the World achievement banners),
  `items.json`, `characters.json`, `cardpacks.json`, `fabricator.json`, `alterations.json`, `collectionbook.json` and
  `upgrades.json` (the Infantry Rifle, the Valentine's crossbow, the Driftboard's spawner, the Overtime tokens and the free
  Season 8 Battle Pass token, two new hero sets of each class (HID_*_021 and _022, HID_Outlander_020 and _021) and the
  new outfits' heroes, the medieval sniper rifle and its perk group, the achievement and Frostnite banner card packs; six
  Deco packs gone), `quests.json`, `objectivestats.json` and `world.json` (Frostnite's weeks 7 and 8 challenge quests);
  the other eight are 7.30's, byte for byte.
  8.00's (CL-5203069, Update v8.00, Season 8's first build) is `4.22.0-5203069+++Fortnite+Release-8.00` (no
  `Build.version`; the build folder is `8.00-CL-5203069\8.00-CL-5203069\Fortnite`) with 7.40's full data (Cert's files
  with `gamedata/5046157` applied) as the fifth argument, and the main key FModel's settings hold for its build folder.
  A full install: 20 paks besides Core-Launcher's config pak, pakchunk0 and its s1 to s8, pakchunk1 and pakchunk1_s1,
  the language paks 2, 5, 7, 8 and 9 and the keyed pakchunk1000 to 1002, read on the backend's keychain but
  pakchunk1001, which is the only one it has a key for. Its mission alerts are still the fifth argument's. No extractor
  change. Against 7.40 twenty files change: `athena.json` (123 cosmetics: Blackheart, Hybrid, Sidewinder, Peely, Ember,
  Luxe, the Season 8 Battle Pass's outfits, Wraps, toys, pets and emotes; Season 8's Battle Pass (BRSeason8, 100 tiers)
  with its free weekly challenges (Season8_Free_Schedule, ten bundles from 28 February), the paid ones (Season8_Paid_
  Schedule: Blackheart's and Hybrid's progressive challenges) and its cumulative bundle; Season8_Shiny_Schedule, Luxe's;
  the loot tables with the Pirate Cannon's and the geysers' rows), `items.json`, `characters.json`, `cardpacks.json`,
  `fabricator.json`, `alterations.json`, `collectionbook.json`, `upgrades.json`, `quests.json`, `objectivestats.json`,
  `world.json`, `banners.json`, `cardpacks.json`, the skill tree's, the daily rewards', the collection book's and
  Save the World's; the other five are Cert's, unchanged.
  8.20's (CL-5625478, Update v8.20) is `4.22.0-5625478+++Fortnite+Release-8.20` (no `Build.version`; the build folder is
  `8.20-CL-5625478\8.20`) with 8.00's full data (Cert's files with `gamedata/5203069` applied) as the fifth argument, and
  the main key FModel's settings hold for its build folder. A full install: pakchunk0 and its s1 to s8, pakchunk1 and
  pakchunk1_s1, the language paks and the keyed pakchunk1000 to 1002, of which only pakchunk1000 is read on the backend's
  keychain. Its mission alerts are still the fifth argument's. One extractor change: 8.20's challenge schedules name their
  event flag as CalendarEventTag (Schedule_LTM_Heist_V2: EventFlag.LTM_HighStakes) where earlier builds had EventName, and
  it is written as eventName the same way; earlier builds' committed overlays weren't re-extracted. Against 8.00 twelve
  files change: `athena.json` (78 cosmetics: Kuno, Kenji, Psion, Axiom, Lucky Rider, Marino, the pirates, the Heist back
  bling and wraps...; three of 8.00's pakchunk1001 ones gone, Warpaint, Rose Leader's pickaxe and Stars and Stripes, as
  8.20 has no key for their pak; 26 quests, the High Stakes Challenges' schedule and bundle and 11 variant tokens),
  `items.json`, `characters.json`, `cardpacks.json`, `fabricator.json`, `alterations.json`, `collectionbook.json`,
  `homebasenodes.json`, `upgrades.json`, `quests.json`, `objectivestats.json` and `world.json` (Save the World's Yarrr!
  quests, the Pirate Llama and Blakebeard's hero quest among them).
  8.30's (CL-5793395, Update v8.30) is `4.23.0-5793395+++Fortnite+Release-8.30` (no `Build.version`; FModel reads its paks
  as UE 4.23, and a 4.22 run gave the same data; the build folder is `windows-8.30\8.30`) with 8.20's full data (Cert's
  files with `gamedata/5625478` applied) as the fifth argument and the main key FModel's settings hold for its build
  folder. A full install: pakchunk10 and its s1 to s8, pakchunk11 and pakchunk11_s1 (8.30's names for chunks 0 and 1), the
  language paks and the keyed pakchunk1000 to 1004, of which the keychain opens all but 1001. Its mission alerts are still
  the fifth argument's. One extractor change: Season 8's challenge schedules name their category as CategoryTag (a
  gameplay tag: the outfits' BundleSchedule_Styles_* and the progressive schedules are ChallengeCategory.Style) instead of
  CategoryID; the tag is written as `category`, and ChallengeCategory.Style schedules are kept as the Styles ones were, so
  8.30's data has the outfits' challenges again (8.00's and 8.20's overlays, made before, have none). Against 8.20 ten
  files change: `athena.json` (26 cosmetics: Inferno, Ruin, Birdie, Stealth Reflex, Buccaneer's Bounty's rewards...; 8.00's
  Wild Streak and Rose Glow back, in a pak the keychain opens; Fierce Cloudpuff's loading screen gone; the Buccaneer's
  Bounty and Inferno Challenges), `items.json`, `characters.json` (BombSquad Kyle), `banners.json`, `fabricator.json`,
  `alterations.json`, `collectionbook.json`, `upgrades.json`, `quests.json` (20 achievement and filler quests' rewards) and
  `world.json` (Lost in Transit's mission generator and primary mission, MissionGen_EliminateAndCollect_WR).
  8.40's (CL-6005771, Update v8.40) is `4.23.0-6005771+++Fortnite+Release-8.40` (no `Build.version`; its exe's
  FEngineVersion is 4.23.0-6005771; the build folder is `8.40-CL-6005771\8.40-CL-6005771\Fortnite`) with 8.30's full data
  (Cert's files with `gamedata/5793395` applied) as the fifth argument and the main key FModel's settings hold for its
  build folder. A full install in 8.30's layout with the keyed pakchunk1000 to 1009, of which the keychain opens all but
  1002. Its mission alerts are still the fifth argument's. No extractor change. Against 8.30 ten files change:
  `athena.json` (30 cosmetics: Air Royale's Supersonic, Gauge, Surefire and Callsign wraps, the Easter outfits Hopper,
  Pastel, Nitehare and Gemini with their back blings and pickaxes, Splode, Globetrotter, Electro-fied!...; the Air Royale
  Challenges (Schedule_LTM_Goose), the Ruin Challenges (Season8_Ruin_Schedule, always shown) and Gemini's styles; week 8's
  challenges; the Battle Pass's friend XP boosts raised), `characters.json` and `items.json` (their heroes, Save the World's
  Bunny Brawler Luna and Dashing Hare Ken, the Air Royale Stormwing weapons, the Egg Launcher, two perks), `banners.json`,
  `collectionbook.json`, `alterations.json`, `fabricator.json`, `upgrades.json`, `objectivestats.json` (Air Royale's
  stats, the endless outposts') and `world.json`.
  8.50's (CL-6058028, Update v8.50) is `4.23.0-6058028+++Fortnite+Release-8.50` (no `Build.version`; its exe's
  FEngineVersion is 4.23.0, 0x170004 beside the ++Fortnite+Release-8.50 branch; the build folder is `8.50-CL-6058028\8.50`)
  with 8.40's full data (Cert's files with `gamedata/6005771` applied) as the fifth argument and the main key FModel's
  settings hold for its build folder. A full install in 8.40's layout with the keyed pakchunk1000 to 1011, of which the
  keychain opens all but 1003. Its mission alerts are still the fifth argument's. No extractor change. Against 8.40
  sixteen files change: `athena.json` (39 cosmetics: Endgame's Black Widow and Star-Lord with their gear, the Avengers
  Quinjet and the Assemble loading screen, Sterling, Daring Duelist, Dream, Luminos, Aura, Guild, Cole, the Beastmode
  wraps...; one gone, EID_RunningManV3; the Endgame Challenges (Schedule_LTM_Ashton) and their stats; weeks 9 and 10),
  `items.json` and `characters.json` (their heroes, Cottontail Eagle Eye, the Duet, the Endgame items and Infinity Stones,
  Twine Peaks' T21 to T25 card packs), `world.json` (five Theater_Endgame_Zone difficulties: Twine Peaks' harder top end),
  `cardpacks.json`, `collectionbook.json`, `upgrades.json`, `fabricator.json`, `banners.json`, `homebasenodes.json`,
  `objectivestats.json`, `quests.json`, `expeditions.json`, `squads.json`, `inventory.json` and `transmog.json`.
  Season8_ExtraCredit_Schedule (Season 8's Overtime Challenges, which name no CalendarEventTag and no tier gives) isn't
  written: 8.50's overlay was made before the change 8.51's brought (below).
  8.51's (CL-6165369, Update v8.51) is `4.23.0-6165369+++Fortnite+Release-8.51` (no `Build.version`; the exe's branch is
  ++Fortnite+Release-8.51, built 30 April 2019; the build folder is `windows-8.51\Fortnite 8.51`) with 8.50's full data
  (Cert's files with `gamedata/6058028` applied) as the fifth argument and the main key FModel's settings hold for its build
  folder. A full install in 8.50's layout with the keyed pakchunk1000 to 1009, of which the keychain opens all but 1002.
  One extractor change: a schedule that names no flag of its own (no EventName or CalendarEventTag, only its
  CalendarEventName) takes its bundles' CalendarEventTag as its `eventName` when they share one, so
  Season8_ExtraCredit_Schedule is written with EventFlag.LTE_S8_ExtraCredit, and with it the season's event schedules
  include Season7_OT_Schedule (8.51's names only its calendar event too; its flag, LTE_S7_OverTime, isn't served on 8.51).
  No earlier overlay was redone. Against 8.50 only `athena.json` changes: the two schedules and their bundles, and
  AthenaLootPackages_Client (a Minigun row and an SMG row's NamedWeightMult: the Unvaulting's GW.* loot weights).
  9.00's (CL-6337466, Update v9.00) is `4.23.0-6337466+++Fortnite+Release-9.00` (no `Build.version`; its Dumper-7 SDK is
  4.23.0-6337466; the build folder is `9.00-CL-6337466\9.00-CL-6337466\Fortnite`) with 8.51's full data (Cert's files with
  `gamedata/6165369` applied) as the fifth argument and the main key FModel's settings hold for its build folder. 8.51's
  layout with only the keyed pakchunk1000 to 1002, of which the keychain opens 1002. Its mission alerts are still the fifth
  argument's. One extractor change: 9.00 renames EFortRarity (Common, Uncommon, Rare, Epic, Legendary, Mythic, Transcendent,
  Unattainable for 8.51's Handmade, Ordinary, Sturdy, Quality, Fine, Elegant, Masterwork and Legendary; the same items keep
  their tier), so from CL 6337466 a rarity is written by its earlier name, which every build's data and the backend use,
  and the tables with a column per rarity (WeaponDurabilityRarity, ConversionControlCosts) are read by 9.00's own names
  (8.51's Epic and Badass have none). The first 9.00 overlay, made without it, had 9.00's names: the Perk Recombobulator's
  groups found no perk (CI's alterations test) and the Uncommon traps' durability fell to 1. Against 8.51 fifteen files change: `athena.json` (117 cosmetics, none gone: Season 9's
  Battle Pass, Rox, Sentinel, Bunker Jonesy, Vega, Stratus, Demi, Vendetta, Kyo, the Holographic umbrella; AthenaSeason9 and
  its schedules, the Fortbytes' Season9_Fortbyte_Schedule with its hundred DaysFromEventStart quests, Schedule_LTM_Wax
  without its quests), `items.json`, `quests.json` (Save the World's S9_* quest line, the Wargames dailies),
  `world.json`, `objectivestats.json`, `characters.json`, `cardpacks.json`, `collectionbook.json`,
  `alterations.json`, `banners.json`, `dailyrewards.json`, `expeditions.json`, `fabricator.json`, `transmog.json`
  and `upgrades.json`; the other five are 8.51's.
  9.01's (CL-6428087, Update v9.01) is `4.23.0-6428087+++Fortnite+Release-9.01` (no `Build.version`; its Dumper-7 SDK is
  4.23.0-6428087; the build folder is `windows-9.01`) with 9.00's full data (Cert's files with `gamedata/6337466` applied)
  as the fifth argument and the main key FModel's settings hold for its build folder. 9.00's layout with only the keyed
  pakchunk1000 and 1001, of which the keychain opens 1001. Its mission alerts are still the fifth argument's. No extractor
  change. Against 9.00 four files change: `athena.json` (7 cosmetics: John Wick, his Simple Sledge, Assassin Pack, the
  One Shot umbrella, the Gold Token back bling and the Be Seeing You and Bulletproof emotes; the Wick's Bounty quests'
  9.01 counts, 120, 20 and 5, and their damage rows' Homebase.Class target; Season8_Paid_Schedule kept past Season 8, as
  9.01's AthenaSeason8 no longer takes it at the season's end), `items.json` and `characters.json` (John
  Wick's hero and Simple Sledge), and `objectivestats.json` (nine craft rows whose conditions name 9.00's rarities, Rare
  and Epic, where 9.00's named Sturdy and Quality); the other files are 9.00's.
  9.10's (CL-6639283, Content Update v9.10) is `4.23.0-6639283+++Fortnite+Release-9.10` (no `Build.version`; its Dumper-7
  SDK is 4.23.0-6639283; the build folder is `windows-9.10`, its `9.10` folder) with 9.01's full data (Cert's files with
  `gamedata/6428087` applied) as the fifth argument and the main key FModel's settings hold for its build folder. 9.01's
  layout with the keyed pakchunk1000 to 1009, of which the keychain opens all but 1005. Its mission alerts are still the
  fifth argument's. No extractor change. Against 9.01 ten files change: `athena.json` (1,841 cosmetics, 39 more, none
  gone: the Hang Time set's Grind and Clutch, the Back Board and the Downtown Drop sprays, Takara, Doggo, Wilde, Scimitar and
  Sandstorm, Dark Vertex, emotes and wraps; the Downtown Drop Challenges, BundleSchedule_Event_VigilanteBoard,
  and the Hang Time styles' schedules; 20 variant tokens; 78 objective stats), `items.json` and `fabricator.json` (the Burst SMG, Creative's
  Grind power-up, prefabs and galleries), `characters.json` and `collectionbook.json` (Save the World's Rex Jonesy and
  Fossil Southie), `quests.json` and `world.json` (the Space Rocks and Hexed Wargames: simulation, challenge and daily
  quests), `cardpacks.json` (their banners), `alterations.json` and `upgrades.json` (the RetroSciFi heroes' and burst
  rifle's rows ahead of their update); the other files are 9.01's. CL-6573057 (Update v9.10) has no copy here and plays on
  this data (`src/gamedata/read.js` laterData).
  9.20's (CL-6822798, Update v9.20) is `4.23.0-6822798+++Fortnite+Release-9.20` (no `Build.version`; no Dumper-7 SDK at its
  extraction; the build folder is `9.20-CL-6822798\9.20-CL-6822798\Fortnite`) with 9.10's full data (Cert's files with
  `gamedata/6639283` applied) as the fifth argument and the main key FModel's settings hold for its build folder. 9.10's
  layout with the keyed pakchunk1000 to 1016, of which the keychain opens all but 1008 and 1012. Its mission alerts are
  still the fifth argument's. No extractor change. Against 9.10 thirteen files change (banners, inventory, squads and
  transmog only in key order): `athena.json` (1,889 cosmetics, 49 more and Gemini gone: Tempest and Bolt's set, Breakpoint,
  Asmodeus and Callisto, the Toy Trooper pair, the World Cup music; Breakpoint's styles and Update v9.21's Horde Rush
  challenges; the Fortbytes' new rows), `items.json`, `fabricator.json` and `upgrades.json` (the Retro Sci-Fi weapons,
  the Tar Pit, Creative's trigger, storm controller, power-ups and Pueblo prefabs, Update v9.21's Proximity Grenade
  Launcher), `characters.json` and
  `collectionbook.json` (the Retro Sci-Fi heroes and Azalea Clark), `quests.json` and `world.json` (Invasion's and Update
  v9.21's Quantum Countdown's Wargames quests, the endless Storm Shield quests, Beyond the Stellar Horizon's missions,
  the weekly quests' new rewards), `cardpacks.json` (the Sci-Fi Llama and the two banners), `alterations.json`,
  `homebasenodes.json` (QuestReward_SecondaryAttack gone: the notes' heavy attacks from the start), `expeditions.json` and
  `objectivestats.json`; the other files are 9.10's.
  9.21's (CL-6922310, Update v9.21) is `4.23.0-6922310+++Fortnite+Release-9.21` (no `Build.version`; the build folder is
  `windows-9.21`, with `FortniteGame` at its top) with 9.20's full data (Cert's files with `gamedata/6822798` applied) as
  the fifth argument and the main key FModel's settings hold for its build folder. 9.20's layout with the keyed
  pakchunk1000 to 1013, of which the keychain opens all but 1007 and 1010. No extractor change. Against 9.20 only
  `athena.json` changes in content: `quest_br_s9_rooster_collectglyphs_01_a`'s next stage is a reward, not a hidden one.
  Update v9.21's Horde Rush challenges, Proximity Grenade Launcher, Quantum Countdown quests and Plasmatron 9000 are
  already 9.20's data. The overlay is still a full one against Cert, as every build's.
  9.30's (CL-7095426, Update v9.30) is `4.23.0-7095426+++Fortnite+Release-9.30` (no `Build.version`; the build folder is
  `9.30-CL-7095426\9.30-CL-7095426\Fortnite`) with 9.21's full data (Cert's files with `gamedata/6922310` applied) as the
  fifth argument and the main key FModel's settings hold for its build folder. 9.21's layout with the keyed pakchunk1000 to
  1027, of which the keychain opens all but 1011. Its mission alerts are still the fifth argument's. No extractor change.
  Against 9.21 `athena.json` (90 more cosmetics: the summer outfits and Stars and Stripes back blings; the 14 Days of Summer's
  schedule and bundle and Season9_Architect_Schedule; 31 more quests, 3 fewer), `items.json`, `quests.json` and `world.json` (Save the
  World's SummerQuest_2019 line, Storm Shield Endurance's EnduranceWave30 quests and the Shortcut, Meltdown and RiotCity
  Wargames), `cardpacks.json`, `characters.json`, `collectionbook.json`, `alterations.json`, `fabricator.json`, `banners.json`,
  `objectivestats.json`
  and `upgrades.json` change; the overlay is a full one against Cert.
  9.40's (CL-7315705, Update v9.40) is `4.23.0-7315705+++Fortnite+Release-9.40` (no `Build.version`; the build folder is
  `windows-9.40`, with `FortniteGame` at its top) with 9.30's full data (Cert's files with `gamedata/7095426` applied) as
  the fifth argument and the main key FModel's settings hold for its build folder. Its keyed paks are pakchunk1000 to 1007,
  of which the keychain opens all but 1002. No extractor change. Against 9.30 `athena.json` (58 more cosmetics: the Banner
  troopers, Mecha Team Leader, Cyber Karate, World Cup and Birthday sets; Update v9.41's Season9_OT_Schedule and
  Schedule_Birthday2019_BR; 21 more quests), `quests.json` (Save the World's AnniversaryQuest_2019 pair), `items.json`,
  `cardpacks.json` (the 2nd Year Birthday Llama), `characters.json` (Birthday Brigade Jonesy), `collectionbook.json`,
  `alterations.json`, `fabricator.json`, `banners.json`, `homebasenodes.json` (the Storm Shield Defense 10 hero loadouts),
  `dailyrewards.json` and `upgrades.json` change; `world.json` is 9.30's. The overlay is a full one against Cert.
  10.00's (CL-7704164, Content Update v10.00) is `4.23.0-7704164+++Fortnite+Release-10.00` (no `Build.version`; the build
  folder is `windows-10.00`, with `FortniteGame` at its top) with 9.41's full data (Cert's files with `gamedata/7609292`
  applied) as the fifth argument and the main key FModel's settings hold for its build folder. Its keyed paks are
  pakchunk1000 to 1003, of which the keychain opens all but 1000. Extractor change: Season X's Missions name two more
  `QuestUnlockType`s, ChallengesCompletedToUnlock and BundleLevelup, written as `unlockType`/`unlockValue` like
  DaysFromEventStart, and a `BundleCompletionRewards` step's `bBundlePrestige` is written as `prestige`. Against 9.41
  `athena.json` (146 more cosmetics and one gone, `eid_majorlazerdance`; AthenaSeason10; the Missions, Urgent Missions
  and Season X style schedules), `items.json`, `quests.json`, `cardpacks.json`, `characters.json`, `collectionbook.json`,
  `alterations.json`, `banners.json`, `expeditions.json`, `fabricator.json`, `homebasenodes.json`, `inventory.json`,
  `objectivestats.json`, `squads.json`, `transmog.json`, `upgrades.json` and `world.json` change. CL-7658179 (Update v10.00) has no paks here.
  10.10's (CL-7955722, Content Update v10.10) is `4.23.0-7955722+++Fortnite+Release-10.10` (no `Build.version`) with
  10.00's full data (Cert's files with `gamedata/7704164` applied) as the fifth argument and the main key FModel's settings
  hold for its build folder. Its keyed paks are pakchunk1000 to 1007, of which the keychain opens all but 1002. Extractor
  changes: 10.10 splits `Balance/DefaultGameData` into `DefaultGameDataCommon` (FortGameData), `DefaultGameDataCosmetics`,
  `DefaultGameDataSTW` and `DefaultGameDataBR` (DefaultGame.ini's GameDataName* keys), each property under its old name, so
  their properties together are read as DefaultGameData's; it drops `Balance/AthenaGameData` (its season levels are
  AthenaSeason10's, as since 1.11); and it takes the fabricator out (OutpostData has no FabricatorData), so
  `fabricator.json` keeps only `postTemplateId` and no goo values. Against 10.00 `athena.json` (50 more cosmetics, the
  Missions' Worlds Collide and later weeks, Urgent Missions 3 and 4), `items.json` (the V6 Launcher, SMG transform keys),
  `alterations.json`, `cardpacks.json`, `characters.json`, `collectionbook.json`, `fabricator.json`, `transmog.json`,
  `upgrades.json`, `banners.json` and `world.json` (one mission generator less) change.
  10.20's (CL-8456527, Content Update v10.20) is `4.23.0-8456527+++Fortnite+Release-10.20` (no `Build.version`) with
  10.10's full data (Cert's files with `gamedata/7955722` applied) as the fifth argument and the main key FModel's settings
  hold for its build folder. Its keyed paks are pakchunk1000 to 1008, of which the keychain opens all but 1003. No extractor
  change. Against 10.10 `athena.json` (47 more cosmetics: the Psycho Bandit set, Rogue Spider Knight, Vulture, Sledge, the
  Save the World pickaxes Pickaxe_ID_STW001 to _STW007; Urgent Missions 5 and 6, the Welcome to Pandora challenges,
  Rogue Spider Knight's styles; 82 more quests), `items.json` (the Boombox set, the Rad heroes, the Sound Wall trap; the
  608 placeholder `_t06` schematics are gone from 10.20's paks), `quests.json` (The Long Road Home, Hit the Road's weeks 5
  and 6, Strange Lands and Well-Traveled, the pickaxe quests), `world.json` (MissionGen_LongWayHome, ZT_LongWayHome, the
  Theater_Starlight rows), `alterations.json`, `cardpacks.json` (the Rad Llama), `characters.json`, `collectionbook.json`,
  `homebasenodes.json`, `objectivestats.json`, `banners.json` and `upgrades.json` (the Boombox and Sound Wall recipes,
  Update v10.20's cheaper Healing Pad, the `_t06` evolutions gone) change.
  10.30's (CL-8569414, Update v10.30) is `4.23.0-8569414+++Fortnite+Release-10.30` (no `Build.version`) with 10.20's full
  data (Cert's files with `gamedata/8456527` applied) as the fifth argument and the main key FModel's settings hold for its
  build folder. Its keyed paks are pakchunk1000 to 1016, of which the keychain opens all but 1002, 1005, 1010 and 1014. No
  extractor change. Against 10.20 `athena.json` (53 more cosmetics: Guaco, Sizzle Sgt., Moxie, Payback, Limelight, Hotwire,
  The Scientist and Star Surge, P-1000; Urgent Mission 7, A Meteoric Rise, the P-1000 Challenges, Season X's Missions 7 to
  9 filled in; 36 more quests), `items.json` (the Boombox launcher, three Creative devices), `quests.json` (Hit the Road's
  weeks 7 and 8, Strange Lands' three runs, the placeholder `(TEMP)` S10_Fetch_Quest_B1, _B2, S10_Kill_Quest_B3 and
  CannyValley_Reactive_DemoTape that nothing grants), `world.json` (their quest paths, BP_ZT_Athena_EmptyTest),
  `cardpacks.json`, `characters.json`, `collectionbook.json`, `objectivestats.json`, `upgrades.json` (the Boombox launcher's
  recipes) and the files whose keys only changed order change.
  10.31's (CL-8723043, Update v10.31) is `4.23.0-8723043+++Fortnite+Release-10.31` (no `Build.version`) with 10.30's full
  data (Cert's files with `gamedata/8569414` applied) as the fifth argument and the main key FModel's settings hold for its
  build folder. Its keyed paks are pakchunk1000 to 1011, of which the keychain opens all but 1001, 1003, 1006 and 1009. No
  extractor change. Against 10.30 only `athena.json` (Fortnite X Batman's nineteen cosmetics, whose names are placeholders
  such as `Set_01_EA` in its data; the Gothic Urgent Missions and the Welcome to Gotham City Challenges; A Meteoric Rise's
  quests marked `requiresBattlePass`), `banners.json` (BRS10BlackMonday, BRS10BlackMondayTeaser), `characters.json` and
  `items.json` (the Batman heroes, WID_Athena_BadgerBangsNew and WID_Badger_Grape_VR, the Explosive Batarang's and the
  Batman Grapnel Gun's; the TID_ZippyTroutTrap traps' durability; TID_Creative_CreaturePlacer gone) change.
  10.40's (CL-9380822, Update v10.40) is `4.23.0-9380822+++Fortnite+Release-10.40` (no `Build.version`) with 10.31's full
  data (Cert's files with `gamedata/8723043` applied) as the fifth argument and the main key FModel's settings hold for its
  build folder. Its keyed paks are pakchunk1000 to 1004 and 1007, of which the keychain opens all but 1001. No extractor
  change. Against 10.31 `athena.json` (41 cosmetics, some with placeholder names such as `Set_01_DA` in its data: The
  Paradigm, Stoneheart and Cupid's Dagger, the Go Home! and Welcome! emotes; the Ready or not... and Last Stop Urgent
  Missions, Out of Time, the Zone Wars Challenges, Hot Zone's and Danger Zone's style challenges, Season X's ninth week;
  `removedAtSeasonEnd` gains the Out of Time token; 37 more objective stats), `characters.json`, `items.json` (their heroes,
  the Boombox hammer and drum shotgun schematics, Deco_Butterfly), `alterations.json` (the BlackMetal and Melee.Damage.N to
  P groups), `collectionbook.json`, `upgrades.json` (the new schematics' recipes), `quests.json` (Hit the Road's
  Complete_Quinn3 and _Beatbot, the Timeless quests' counts, Canny Valley's after-credits demo tape), `objectivestats.json`
  (Season 11's placeholder quests' stats) and `world.json` (their quest paths, BP_ZT_Athena_Crucible) change.
  11.00's (CL-9603448, Update v11.00, Chapter 2 Season 1) is `4.24.0-9603448+++Fortnite+Release-11.00` (no
  `Build.version`; UE 4.24, mapped in `Program.cs` as FModel reads its paks) with 10.40's full data (Cert's files with
  `gamedata/9380822` applied) as the fifth argument and the main key FModel's settings hold for its build folder. Its keyed
  paks are pakchunk1000 to 1004, all on the keychain. One extractor change: an XP-only season (AthenaSeason11's
  bXpOnlySeason) adds `xpOnlySeason`, `extendedLevels` (SeasonXpOnlyExtendedCurve, levels 100 to 999), `restedXp`
  (RestedXpDailyGrant, RestedXpMaxAccrue, RestedXpMultiplier), `battlePassOfferId` and `punchCard` (the medals'
  DailyPunchCard: each punch's XP and rested XP) to the season, and from 13.00
  `repeatableDailies` (the Quick Challenges' RepeatableDailiesCard); earlier seasons extract as before. A second one, for the
  Career screen's Feats: UFortFeatItemDefinition quests (`Athena/Items/Quests/Feats`) are written as quests with `feat`, a
  bundle tagged ChallengeBundle.Token.Store.CompletionTimes gets `storeCompletionTimes` and its `CareerQuestBitShifts` as
  `careerQuests`, one tagged ChallengeBundle.Operation.DeleteQuestsOnCompletion `deleteQuestsOnCompletion`, and the
  schedules SeasonGrantsToEveryone gives are written with the season's (Season11_Feat_BundleSchedule and Season11_Feat_Bundle). Against 10.40 every file
  but `accountlevels.json`, `dailyrewards.json`, `fabricator.json` and `research.json` changes: `athena.json` (AthenaSeason11,
  its XP table of 10,000 to 80,000 a level, 157 cosmetics, the Season 11 Missions, Alter Ego and Unfused challenges).
  11.01's (CL-9728272, Update v11.01) is `4.24.0-9728272+++Fortnite+Release-11.01` (no `Build.version`) with 11.00's full data as
  the fifth argument. Its keyed paks are pakchunk1000 to 1006, all on the keychain. No extractor change. Against 11.00
  `athena.json` (57 cosmetics, Season11_Feat_Bundle without Feat_Season11_HideDumpster in the build's and Core's server assets
  paks alike, so its `careerQuests` is the extractor's 42 and nothing is carried by hand, NumSeasonLevels 1,000),
  `characters.json`, `items.json` (Willow, JONESEE-BOT's Epic tiers gone), `collectionbook.json` (the Fortnitemares weapon
  pages' names), `quests.json` and `objectivestats.json` (the eight S11_*_E quests) and `world.json` (the Haunted Hotel's
  missions and zone themes) change.
  11.10's (CL-9901083, Update v11.10) is `4.24.0-9901083+++Fortnite+Release-11.10` with 11.01's full extraction as the fifth
  argument. Its keyed paks are pakchunk1000 to 1005, all on the keychain. Two new shapes: a quest's `RewardsTable` may be a one-row
  table for every quest (QuestTemplateId `*`: AthenaChallengeRewardS11Std and _Low), and `banners.json` has `tokens`, each
  FortBannerTokenType's icon row. Against 11.01 everything but `accountlevels.json`, `dailyrewards.json`, `expeditions.json`,
  `fabricator.json`, `homebasenodes.json`, `inventory.json`, `research.json`, `squads.json` and `transmog.json` changes; its
  Season11_Feat_Bundle has 52 places in the build's and Core's server assets paks alike.
  11.11's (CL-10082788, Update v11.11) is `4.24.0-10082788+++Fortnite+Release-11.11` with 11.10's full extraction as the fifth
  argument. Its keyed paks are pakchunk1000 to 1003, all on the keychain. `athena.json` gains `creativeInventory`, {table, rows}: the Creative inventory's
  list (DefaultGameDataBR's CreativeInventoryTable, CreativeItemDefList) whole, in the import form, for the hotfix that adds the Legendary
  Tactical Submachine Gun (src/events/creativeinventory.js); only 11.11's overlay carries it. Against 11.10 only `athena.json` (two
  cosmetics, the Season 11 sets' real names, the gas pumps' and Alter Ego's objectives), `items.json`, `characters.json` (Razor's
  hero gone), `collectionbook.json` (the Black Blade's slots) and `world.json` (Hit the Road's missions and zones gone) change.
  11.20's (CL-10297577, Update v11.20) is `4.24.0-10297577+++Fortnite+Release-11.20` (no `Build.version`) with 11.11's full extraction
  as the fifth argument. Its keyed paks are pakchunk1000 and 1001, both on the keychain. No extractor change; `creativeInventory` is taken
  out of its overlay by hand, as its list needs no hotfix. Against 11.11 `athena.json` (54 cosmetics, 52 daily challenges, weeks 6 to 8 of
  the Missions), `alterations.json`, `banners.json`, `cardpacks.json`, `characters.json`, `collectionbook.json` (the Storm King's and Black
  Metal pages), `items.json`, `objectivestats.json`, `quests.json` (the four Dungeons', the Mythic Storm King's), `upgrades.json` and
  `world.json` change.
  11.30's (CL-10708866, Update v11.30) is `4.24.0-10708866+++Fortnite+Release-11.30` (no `Build.version`) with 11.21's full extraction
  as the fifth argument. Its keyed paks are pakchunk1000 to 1020: 1009, 1011, 1013, 1014, 1017 and 1019 aren't on the keychain and aren't
  read. No extractor change; `creativeInventory` is taken out of its overlay by hand, as 11.20's. Against 11.21 `athena.json` (117
  cosmetics, the Star Wars, Winterfest and XP coin challenges and the Galileo feats, 16 variant tokens), the Save the World files
  (Frostnite's S11_HoldfastQuest_* and Holly Jolly Ransom's S11_*_Quest_F*/G* quests, CardPack_Event_2019_Winter, the new heroes and
  schematics, the timed Dungeons' packs) change.
  11.31's (CL-10800459, Update v11.31) is `4.24.0-10800459+++Fortnite+Release-11.31` (no `Build.version`) with 11.30's full extraction
  as the fifth argument. Its keyed paks are pakchunk1000 to 1018: 1008, 1010, 1012, 1013 and 1017 aren't on the keychain and aren't
  read. `athena.json` gains `rewardGraphs`, {asset (lower case): {calendarEventName, eventFlag, rewardKey, rewardKeysInternally,
  rewardKeyMaxCount, rewardKeyInitialCount, nodes: [{node, keyCount, minKeyCountToUnlock, daysFromEventStartToUnlock, parentNodes,
  childNodes, grantedAtGraphDestruction, rewards: [{templateId, quantity, giftBox, giftBoxParams}]}]}}: the AthenaRewardEventGraph
  assets of Athena/Items (11.31's Winterfest Lodge, src/profiles/rewardgraphs.js); no earlier build's data has one.
  `creativeInventory` is taken out of its overlay by hand, as 11.20's. Against 11.30 `athena.json` (two cosmetics, a display asset,
  the reward graph) changes.
  12.10's (CL-11883027, Update v12.10) is `4.25.0-11883027+++Fortnite+Release-12.10` (no `Build.version`) with 12.00's full extraction
  as the fifth argument. Its keyed paks are pakchunk1000 to 1003, all on the keychain. One new shape: UFortItemDefinition's MaxStackSize
  is an FScalableFloat ({Value, Curve}) from 12.10, an int32 before; `maxStackSize` is its Value, and the items whose Curve names a row
  (Battle Royale's consumables, Default.Consumables.MaxStackAmount.*) are listed in the run's output. Against 12.00 every file changes
  (34 cosmetics, the Contract Giller challenges, XP coins weeks 3 to 6, Save the World's Fleming spy heroes and weapons and the
  Steampunk bow).
  12.20's Spy Games factions (FortPlayerPerksItemDefinition, Athena/Items/PlayerPerks, template ids `PlayerTech:ptid_spyteam_01`
  and `_02`, EFortItemType::PlayerTech) are `athena.json`'s `playerPerks`, {templateId: {name, maxLevel}}, from Core-Backend #518
  on; only 12.21's (CL-12353830) overlay has them (the fresh extraction differs from the bring-up's in that key alone).
  From 8.00 (CL 5203069) a reward's gift box (and a bundle quest's) is `RewardGiftBox.GiftBoxToUse`, which the extractor
  reads only from Core-Backend #511 on: 12.00's and 12.10's `athena.json` got their bundles' `giftBox` then (326 and 332, 12.00's
  Deadpool Week 1 banner in GB_Generic among them); 8.00 to 11.50's committed overlays still lack them.
  Unlike the other files, the committed `gamedata/athena.json` is 1.8's, not Cert's (empty): requests that
  name no build (CoreV2's match reports) need it (`src/gamedata/athena.js`).
- `alterations.json`: from 4.2 (CL 4072250), the Perk Recombobulator's tables DefaultGameData names (empty before):
  `slotLoadouts` (AlterationSlotsLoadouts: each loadout's slots, their unlock level and rarity, slot definition,
  respeccable flag and SlotInitMin/Max), `slotDefinitions` (AlterationSlotDefinitions: group, BaseRespecCosts),
  `groups` (AlterationGroups: the perks by rarity with their roll weights and exclusion names), `namedExclusions`,
  `migration` (AlterationMigrationMapping: a legacy perk's new perk and additional perk) and `intrinsic`
  (AlterationIntrinsicMapping: the element perk a damage tag gives). In `items.json`, weapons and traps with a loadout
  carry it (`alterationLoadout`, AlterationSlotsLoadoutRow) and their WeaponStatHandle row's `namedWeightRow`, and perks
  (FortAlterationItemDefinition) their upgrade row (`rarityUpgrade`, Evolve.AID.*) and AdditionalRespecCosts
  (`respecCosts`). 4.2's overlay was made with this; no earlier build's data changes.
- `research.json`: the resource collectors (research points): each CollectedResource template's payout and the
  homebase attributes its rate, capacity and wallet cap come from, what each skill tree node adds to those attributes
  (its CommandConsole_GEImporter rows) and the account buffs that multiply them (BuffEffects modifiers).

## Other builds

`gamedata/` is Cert's (CL-3532353). A build whose data differs keeps only its differences, in `gamedata/<changelist>/`:
each file there is the JSON merge patch (RFC 7396: objects merge, `null` removes a key, anything else replaces) that turns
Cert's file into that build's. The backend serves each request the data of the build its User-Agent names, Cert's for
any build without a folder (`src/gamedata/read.js`, `perBuild`). To make or refresh an overlay, extract both builds
with the same extractor and diff them (both paks are v3 with an unencrypted index; only the config `.ini` files are
encrypted, with the same key for Cert and 1.2):

```
dotnet run -c Release --project tools/extractor -- "<Cert build folder>" <aes key> <cert output folder>
dotnet run -c Release --project tools/extractor -- "<other build folder>" <aes key> <other output folder>
node tools/overlay/overlay.mjs <cert output folder> <other output folder> <changelist>
```

Without the Cert build at hand, the committed `gamedata/*.json` (all but `theaters.json`) stand in for its extraction:
they are what this extractor makes from Cert (a fresh 1.7.2 extraction is exactly Cert's files with
`gamedata/3700114` applied), and 1.8's overlay (`gamedata/3724489`) was made against them.

`theaters.json` isn't extracted and is shared by every build. From 5.10, whose data has Canny Valley's first act, the
backend redraws that act on it (`src/world/landmarks.js`, `src/world/cannyvalley.js`) from the build's `world.json`.
