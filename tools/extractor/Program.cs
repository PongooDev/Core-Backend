using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using CUE4Parse.Encryption.Aes;
using CUE4Parse.FileProvider;
using CUE4Parse.MappingsProvider.Usmap;
using CUE4Parse.UE4.Objects.Core.Misc;
using CUE4Parse.UE4.Versions;

if (args.Length < 2)
{
    Console.Error.WriteLine("usage: extractor <build folder containing FortniteGame and Engine> <aes key> [output folder] [version] [earlier build's extraction folder] [type mappings .usmap]");
    return 1;
}

var buildRoot = args[0];
var aesKey = args[1].StartsWith("0x") ? args[1] : "0x" + args[1];
var output = args.Length > 2 ? args[2] : Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", "..", "gamedata"));

// Engine/Build/Build.version, or for a build that ships without it (1.10, CL 3790078) the version the client's
// User-Agent gives, "4.19.0-3790078+++Fortnite+Release-Cert", as the fourth argument.
var versionFile = Path.Combine(buildRoot, "Engine", "Build", "Build.version");
JsonNode version;
if (File.Exists(versionFile)) version = JsonNode.Parse(File.ReadAllText(versionFile))!;
else if (args.Length > 3 && Regex.Match(args[3], @"^(\d+)\.(\d+)\.\d+-(\d+)\+(\+.+)$") is { Success: true } named)
{
    version = new JsonObject
    {
        ["MajorVersion"] = int.Parse(named.Groups[1].Value), ["MinorVersion"] = int.Parse(named.Groups[2].Value),
        ["Changelist"] = int.Parse(named.Groups[3].Value), ["BranchName"] = named.Groups[4].Value
    };
}
else
{
    Console.Error.WriteLine($"{versionFile} is missing: give the build's version (\"4.19.0-3790078+++Fortnite+Release-Cert\") as the fourth argument");
    return 1;
}
var engine = $"{version["MajorVersion"]}.{version["MinorVersion"]}";
var changelist = version["Changelist"]?.GetValue<int>() ?? 0;
// 9.00 (CL 6337466) renames EFortRarity (its SDK: Common, Uncommon, Rare, Epic, Legendary, Mythic, Transcendent,
// Unattainable; 8.51's Handmade, Ordinary, Sturdy, Quality, Fine, Elegant, Masterwork, Epic, Badass, Legendary), the same
// items keeping their tier (8.51's Sturdy items are 9.00's Rare ones, its Legendary five 9.00's Unattainable). The data keeps
// the earlier names, which every build's data and the backend use; tables with a column per rarity (the durability and
// conversion cost rows) are read by the build's own names.
RarityNames.Renamed = changelist >= 6337466;
var game = engine switch
{
    "4.16" => EGame.GAME_UE4_16,
    "4.19" => EGame.GAME_UE4_19,
    "4.20" => EGame.GAME_UE4_20,
    "4.21" => EGame.GAME_UE4_21,
    // 7.00 (CL 4629139, Season 7) is UE 4.22: its FEngineVersion is 4.22 (the exe stores 0x00160004, major 4 and minor 22),
    // and its curve tables are 4.22's (ECurveTableMode: read as 4.21, the Research page's ResearchSystemUpgradesTable and the
    // upgrade level costs, ratings and recycle XP came out empty).
    "4.22" => EGame.GAME_UE4_22,
    // 8.30 (CL 5793395) is UE 4.23, as FModel reads its paks; 8.40 (CL 6005771), 8.50 (CL 6058028) and 9.00 (CL 6337466) too.
    "4.23" => EGame.GAME_UE4_23,
    // 11.00 (CL 9603448, Chapter 2 Season 1) is UE 4.24, as FModel reads its paks.
    "4.24" => EGame.GAME_UE4_24,
    // 12.00 (CL 11556442, Chapter 2 Season 2) is UE 4.25, as FModel reads its paks: they are pak version 10 (path hash
    // index), 11.50's version 8. It ships without Build.version: "4.25.0-11556442+++Fortnite+Release-12.00".
    "4.25" => EGame.GAME_UE4_25,
    // 13.00 (CL 13649278, Chapter 2 Season 3) is UE 4.26, as FModel reads its paks (GAME_UE4_26; plain paks, no IoStore).
    // It ships without Build.version: "4.26.0-13649278+++Fortnite+Release-13.00".
    "4.26" => EGame.GAME_UE4_26,
    _ => throw new NotSupportedException($"Engine {engine} is not mapped yet")
};

var paksFolder = new DirectoryInfo(Path.Combine(buildRoot, "FortniteGame", "Content", "Paks"));
var provider = new DefaultFileProvider(paksFolder, SearchOption.TopDirectoryOnly, new VersionContainer(game), StringComparer.OrdinalIgnoreCase);
// Core's own pak isn't the build's data: Core-Launcher installs the server assets beside the build's paks
// (pakchunkCoreServerAssets-WindowsClient_P.pak, Core-ServerAssets), and read with them it doubles the build's files
// (6.01's folder with it: no display asset matched, the map pins doubled, heroes the build's own readable paks lack). A
// folder holding one has only its other paks read; a folder without one is read whole, as before. Core-Launcher's config
// pak (pakchunkCoreConfig-WindowsClient_P.pak, the purchase page's NoRedist config for 6.01+, which 7.00's folder holds) is
// Core's too and isn't read either.
var corePaks = paksFolder.Exists
    ? paksFolder.GetFiles("*CoreServerAssets*.pak").Concat(paksFolder.GetFiles("pakchunkCoreConfig-*.pak")).ToArray()
    : [];
if (corePaks.Length > 0)
{
    foreach (var pak in paksFolder.GetFiles("*.pak").Concat(paksFolder.GetFiles("*.utoc")).Where(pak => !corePaks.Any(core => core.FullName == pak.FullName))) provider.RegisterVfs(pak);
    Console.WriteLine($"Not read, Core's own: {string.Join(", ", corePaks.Select(pak => pak.Name))}");
}
else provider.Initialize();
// 14.40 (CL 14550713) ships its packages in IoStore containers (.utoc and .ucas beside the paks). Those packages are
// unversioned: they name no properties, so they are read with the build's own type mappings (a .usmap made from its exe),
// the sixth argument. Read without them every property comes out empty, so the run stops instead.
var containers = paksFolder.Exists && paksFolder.GetFiles("*.utoc").Length > 0;
if (args.Length > 5 && File.Exists(args[5])) provider.MappingsContainer = new FileUsmapTypeMappingsProvider(args[5]);
else if (containers)
{
    Console.Error.WriteLine("The build's packages are in IoStore containers: give its type mappings (.usmap) as the sixth argument");
    return 1;
}
JsonConvert.PackagePaths = containers;
provider.SubmitKeys([new KeyValuePair<FGuid, FAesKey>(new FGuid(), new FAesKey(aesKey))]);
// The given key opens the build's main paks (guid zero). When none opens, the key is the wrong one for this build (not Core's
// pak in the folder: a build's own paks are read the same with it), and the run would stop later at a missing file.
var mainPaksUnread = provider.UnloadedVfs.Where(vfs => vfs.EncryptionKeyGuid == new FGuid() && vfs.Name != "global.utoc").Select(vfs => vfs.Name).ToList();
if (mainPaksUnread.Count > 0) Console.Error.WriteLine($"The given AES key opens none of the build's main paks ({mainPaksUnread.Count} unread): it isn't this build's key.");
// A pak on a key of its own is read when the backend's own keychain (src/store/keychain.json, "<pak guid>:<base64 key>"
// entries, what the storefront's keychain route serves) has its key: the client is given that key at login and mounts the
// pak (6.20's pakchunk1000, Bunnymoon), so its cosmetics are the build's. A pak whose key isn't in it stays unread, as
// before. Nothing of the key is printed.
var keychainFile = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", "..", "src", "store", "keychain.json"));
if (File.Exists(keychainFile) && provider.RequiredKeys.Count > 0)
{
    var required = provider.RequiredKeys.ToHashSet();
    var keyed = new List<KeyValuePair<FGuid, FAesKey>>();
    foreach (var entry in JsonNode.Parse(File.ReadAllText(keychainFile))!.AsArray())
    {
        // "<32 hex digits>:<base64 key>[:<what the pak holds>]"; other entries (a few name a pak's asset) aren't a key.
        var parts = entry!.GetValue<string>().Split(':');
        if (parts.Length < 2 || !Regex.IsMatch(parts[0], "^[0-9A-Fa-f]{32}$") || !Regex.IsMatch(parts[1], "^[A-Za-z0-9+/]{43}=$")) continue;
        var guid = new FGuid(parts[0]);
        if (!required.Contains(guid) || keyed.Any(pair => pair.Key == guid)) continue;
        keyed.Add(new KeyValuePair<FGuid, FAesKey>(guid, new FAesKey("0x" + Convert.ToHexString(Convert.FromBase64String(parts[1])))));
    }
    var before = provider.MountedVfs.Select(vfs => vfs.Name).ToHashSet();
    if (keyed.Count > 0) provider.SubmitKeys(keyed);
    var mounted = provider.MountedVfs.Select(vfs => vfs.Name).Where(name => !before.Contains(name)).ToList();
    if (mounted.Count > 0) Console.WriteLine($"Read on the backend's keychain: {string.Join(", ", mounted)}");
    var unread = provider.UnloadedVfs.Select(vfs => vfs.Name).ToList();
    if (unread.Count > 0) Console.WriteLine($"Not read, on a key neither given nor in the keychain: {string.Join(", ", unread)}");
}
provider.PostMount();
ContentPaths.Exists = provider.Files.ContainsKey;

var assetTypes = new AssetTypes(provider);

var quests = new SortedDictionary<string, object>(StringComparer.Ordinal);
// 5.0 (CL 4214610) moves Save the World's quest rewards out of the quest (Rewards, HiddenRewards, SelectableRewards, all
// empty) into a table its RewardsTable names (Quests/QuestRewards, FortQuestRewardTableRow rows by QuestTemplateId), read
// once per table.
var rewardTables = new Dictionary<string, JsonObject>(StringComparer.OrdinalIgnoreCase);
// Each quest's object path ("/Game/Quests/.../Name.Name"), as world info names quests (theater and region Requirements,
// tiles' LinkedQuests).
var questPaths = new SortedDictionary<string, object>(StringComparer.Ordinal);
foreach (var file in provider.Files.Values.Where(f => f.Extension == "uasset" && ContentPaths.IsContent(f.Path, "Quests/")))
{
    foreach (var export in provider.LoadPackage(file).GetExports())
    {
        if (export.ExportType != "FortQuestItemDefinition") continue;
        var properties = JsonNode.Parse(JsonConvert.SerializeObject(export))!["Properties"] ?? new JsonObject();
        var quest = (SortedDictionary<string, object>)Quest(properties, assetTypes);
        AddTableRewards(quest, provider, properties, export.Name, rewardTables);
        // A quest done by some of its objectives (ObjectiveCompletionCount: 5.0's HordeQuest_Hidden_0-7, a Storm Shield
        // Defense or a Horde progression quest, one of the two).
        if (properties["ObjectiveCompletionCount"]?.GetValue<int>() is int completionCount and > 0
            && completionCount < ((List<SortedDictionary<string, object>>)quest["objectives"]).Count)
            quest["objectiveCompletionCount"] = completionCount;
        quests[export.Name.ToLowerInvariant()] = quest;
        // A container's export can be spelled otherwise than its file (one name for both, whatever the case): the file's then.
        var questFile = ContentPaths.ToGame(file.PathWithoutExtension);
        var questName = questFile[(questFile.LastIndexOf('/') + 1)..];
        questPaths[export.Name.ToLowerInvariant()] = questFile + "." + (containers && questName.Equals(export.Name, StringComparison.OrdinalIgnoreCase) ? questName : export.Name);
    }
}

var items = new SortedDictionary<string, object>(StringComparer.Ordinal);
var transmogKeys = new SortedDictionary<string, object>(StringComparer.Ordinal);
var tables = new Dictionary<string, JsonObject>(StringComparer.OrdinalIgnoreCase);
JsonObject TableRows(JsonNode? table)
{
    var key = table?["ObjectPath"]?.GetValue<string>() ?? AssetPath(table);
    if (!tables.TryGetValue(key, out var rows)) tables[key] = rows = LoadRows(provider, table);
    return rows;
}

// GetMaxDurability: 1 without the stats row or its WeaponDurabilityRarity row (DurabilityRowName), else
// (max(0, Level - BaseLevel) x DurabilityScale + 1) x the row's column for the definition's rarity, truncated, and 1 if
// that is 0.
JsonNode? Row(JsonObject rows, string name) => rows.FirstOrDefault(r => r.Key.Equals(name, StringComparison.OrdinalIgnoreCase)).Value;
int MaxDurability(JsonNode? statHandle, string rarity, int level)
{
    if (statHandle?["DataTable"] is not JsonObject statTable || statHandle["RowName"]?.GetValue<string>() is not { } statRow || statRow == "None"
        || Row(TableRows(statTable), statRow) is not JsonObject stats) return 1;
    if (stats["Durability"] is not JsonObject durabilityTable || stats["DurabilityRowName"]?.GetValue<string>() is not { } durabilityRow || durabilityRow == "None"
        || Row(TableRows(durabilityTable), durabilityRow) is not JsonObject byRarity) return 1;
    var baseLevel = stats["BaseLevel"]?.GetValue<int>() ?? 0;
    var scale = stats["DurabilityScale"]?.GetValue<float>() ?? 0f;
    var max = (int)(((float)Math.Max(0, level - baseLevel) * scale + 1.0f) * (byRarity[RarityNames.Column(rarity)]?.GetValue<int>() ?? 1));
    return max == 0 ? 1 : max;
}

var expeditions = new SortedDictionary<string, object>(StringComparer.Ordinal);
var characters = new SortedDictionary<string, object>(StringComparer.Ordinal);
var cardPacks = new SortedDictionary<string, object>(StringComparer.Ordinal);
var unmapped = new SortedSet<string>(StringComparer.Ordinal);
var playerPerks = new SortedDictionary<string, object>(StringComparer.Ordinal);
var accountBuffEffects = new SortedDictionary<string, List<string>>(StringComparer.Ordinal);
var disintegrationItems = new SortedDictionary<string, (bool FromRecipe, int FabricationOverride)>(StringComparer.Ordinal);
var schematicRecipes = new Dictionary<string, (int Produced, List<(string TemplateId, int Count)> Costs)>(StringComparer.Ordinal);
var craftingRecipes = new SortedDictionary<string, object>(StringComparer.Ordinal);
foreach (var file in provider.Files.Values.Where(f => f.Extension == "uasset" && assetTypes.IsItemPath(f.Path)))
{
    var gamePath = ContentPaths.ToGame(file.PathWithoutExtension);
    var assetName = gamePath.Split('/').Last();
    if (!provider.TryLoadPackage(file, out var package)) continue;
    var export = package.GetExports().FirstOrDefault(e => e.Name.Equals(assetName, StringComparison.OrdinalIgnoreCase));
    if (export is null || export.ExportType is "FortQuestItemDefinition" or "AthenaDailyQuestDefinition") continue;
    // 12.20's Spy Games factions (UFortPlayerPerksItemDefinition, Athena/Items/PlayerPerks: PTID_SpyTeam_01 GHOST and _02
    // SHADOW), athena items (PlayerTech:, EFortItemType::PlayerTech): athena.json playerPerks. The lobby's tech screen and
    // the match's perk system read the two (12.21 AFortAthenaMutator_Infiltration::GetAvailablePerksForPlayer, RVA 0x4AEB8F0,
    // wants both).
    if (export.ExportType == "FortPlayerPerksItemDefinition"
        && assetTypes.TemplateId($"{gamePath}.{export.Name}", export.ExportType, false) is { } perksTemplateId)
    {
        var perksProperties = JsonNode.Parse(JsonConvert.SerializeObject(export))!["Properties"];
        var perks = new SortedDictionary<string, object>(StringComparer.Ordinal)
        {
            ["maxLevel"] = perksProperties?["MaxLevel"]?.GetValue<int>() ?? 0
        };
        if (perksProperties?["DisplayName"]?["SourceString"]?.GetValue<string>() is { Length: > 0 } perksName) perks["name"] = perksName;
        // The faction's levelling: the accolades' secondary XP of SecondaryXpSource's type (Accolade.Metadata.SecondaryXp.
        // Faction), the XpCurve table's XpToNextLevel by level (Athena_Season12_Intel), and LevelCaps (a cap with no
        // EventFlag always holds, one with a flag while the flag is on).
        if (perksProperties?["SecondaryXpSource"]?["TagName"]?.GetValue<string>() is { Length: > 0 } secondaryXpSource) perks["secondaryXpSource"] = secondaryXpSource;
        if (perksProperties?["XpCurve"] is JsonObject xpCurveReference && provider.TryLoadPackage(PackageFile(xpCurveReference), out var xpCurvePackage)
            && xpCurvePackage.GetExports().FirstOrDefault(e => e.ExportType == "DataTable") is { } xpCurveTable)
        {
            perks["xpToNextLevel"] = (JsonNode.Parse(JsonConvert.SerializeObject(xpCurveTable))!["Rows"]?.AsObject() ?? new JsonObject())
                .Select(row => (Level: row.Value?["Level"]?.GetValue<int>() ?? 0, Xp: row.Value?["XpToNextLevel"]?.GetValue<int>() ?? 0))
                .Where(row => row.Level > 0).OrderBy(row => row.Level).Select(row => row.Xp).ToList();
        }
        if (perksProperties?["LevelCaps"] is JsonArray levelCaps)
        {
            perks["levelCaps"] = levelCaps.Select(cap => (object)new SortedDictionary<string, object>(StringComparer.Ordinal)
            {
                ["eventFlag"] = cap?["EventFlag"]?.GetValue<string>() ?? "",
                ["levelCap"] = cap?["LevelCap"]?.GetValue<int>() ?? 0
            }).ToList();
        }
        playerPerks[perksTemplateId] = perks;
    }
    // 14.20's banner icons, an item each: banners.json has them, as every earlier build's.
    if (export.ExportType == "FortHomebaseBannerIconItemDefinition") continue;
    var profile = ItemClasses.ProfileType(export.ExportType, changelist);
    if (profile is null)
    {
        if (export.ExportType.EndsWith("ItemDefinition") || export.ExportType.EndsWith("Type")) unmapped.Add(export.ExportType);
        continue;
    }
    var templateId = assetTypes.TemplateId($"{gamePath}.{export.Name}", export.ExportType, true);
    if (templateId is null) continue;
    var properties = JsonNode.Parse(JsonConvert.SerializeObject(export))!["Properties"];
    items[templateId] = new SortedDictionary<string, object>(StringComparer.Ordinal)
    {
        ["class"] = export.ExportType,
        ["profile"] = profile,
        ["maxStackSize"] = MaxStackSize(properties?["MaxStackSize"], templateId) ?? ItemClasses.DefaultMaxStackSize(export.ExportType),
        // UFortItemDefinition's constructor leaves Rarity at Ordinary and Tier at No_Tier.
        ["rarity"] = Enum(properties?["Rarity"]) ?? "Ordinary",
        ["tier"] = Enum(properties?["Tier"]) ?? "No_Tier"
    };
    if (Strings(properties?["GameplayTags"]) is { Count: > 0 } itemTags) ((SortedDictionary<string, object>)items[templateId])["tags"] = itemTags;
    // bNeverPersisted: the world profile's save (ConstructBatchUpdate 0x6A9750) only adds items whose definition passes
    // 0x5C53E0 ((+0xF4 & 3) == 0: not bIsAccountItem, not bNeverPersisted), so MCP never holds one.
    if (profile == "theater" && (properties?["bNeverPersisted"]?.GetValue<bool>() ?? ItemClasses.NeverPersistedByDefault(export.ExportType)))
        ((SortedDictionary<string, object>)items[templateId])["neverPersisted"] = true;
    // bInventorySizeLimited: counts toward the account vault limit (account items) or the backpack limit (world items).
    if (properties?["bInventorySizeLimited"]?.GetValue<bool>() ?? ItemClasses.InventorySizeLimitedByDefault(export.ExportType))
        ((SortedDictionary<string, object>)items[templateId])["inventorySizeLimited"] = true;
    // The MCP template's static_max_durability (UFortWorldItemDefinition's template export sub_5FCE60 writes it when
    // bItemHasDurability is set): GetMaxDurability at level 0. Weapons, traps, the edit tool and building pieces
    // (UFortWeaponItemDefinition, sub_837C20) read it from their WeaponStatHandle row; gadgets have their own.
    if (profile == "theater" && ItemClasses.Lineage(export.ExportType).Contains("FortWeaponItemDefinition")
        && (properties?["bItemHasDurability"]?.GetValue<bool>() ?? true))
        ((SortedDictionary<string, object>)items[templateId])["maxDurability"] = MaxDurability(properties?["WeaponStatHandle"], (string)((SortedDictionary<string, object>)items[templateId])["rarity"], 0);
    // The in-game name (DisplayName), for the admin panel.
    if (properties?["DisplayName"]?["SourceString"]?.GetValue<string>() is { Length: > 0 } displayName)
        ((SortedDictionary<string, object>)items[templateId])["name"] = displayName;

    // From 4.2 (CL 4072250), the Perk Recombobulator (UFortAlterableItem): a weapon's or trap's perk slots are its
    // AlterationSlotsLoadoutRow (UFortWeaponItemDefinition +0x770) in DefaultGameData's AlterationSlotsLoadouts, and the
    // perks it never gets are its WeaponStatHandle row's NamedWeightRow (FFortBaseWeaponStats +0x10) in
    // AlterationNamedExclusions (4.2's UFortAlterableItem::GetAlterationRespecOptions, sub_D32030). A schematic's slots
    // are the ones of the world item it crafts (UFortSchematicItemDefinition::GetResultWorldItemDefinition, sub_D66020).
    if (profile == "theater" && properties?["AlterationSlotsLoadoutRow"]?.GetValue<string>() is { } loadoutRow and not "None")
    {
        var weapon = (SortedDictionary<string, object>)items[templateId];
        weapon["alterationLoadout"] = loadoutRow;
        if (properties["WeaponStatHandle"] is { } weaponStats && weaponStats["RowName"]?.GetValue<string>() is { } weaponStatRow and not "None"
            && TableRows(weaponStats["DataTable"])[weaponStatRow]?["NamedWeightRow"]?.GetValue<string>() is { } namedWeightRow and not "None")
            weapon["namedWeightRow"] = namedWeightRow;
    }

    // 4.2's perks (UFortAlterationItemDefinition): the MetaRecipes row UpgradeAlteration raises one a rarity with
    // (UpgradeRarityRecipeHandle, the Evolve.AID.* rows; sub_D33F90) and what replacing a slot's perk with it costs on top
    // of the slot's BaseRespecCosts (AdditionalRespecCosts +0xE80: FIRE-UP!, AMP-UP!, FROST-UP! for the elements).
    if (export.ExportType == "FortAlterationItemDefinition")
    {
        var alteration = (SortedDictionary<string, object>)items[templateId];
        if (properties?["UpgradeRarityRecipeHandle"]?["RowName"]?.GetValue<string>() is { } alterationUpgrade and not "None")
            alteration["rarityUpgrade"] = alterationUpgrade;
        AddItems(alteration, "respecCosts", properties?["AdditionalRespecCosts"], assetTypes);
    }

    // Account buffs (UFortAccountBuffItemDefinition BuffEffects): the gameplay effects the buff puts on the homebase.
    if (export.ExportType == "FortAccountBuffItemDefinition")
        accountBuffEffects[templateId] = (properties?["BuffEffects"]?.AsArray() ?? []).Select(e => AssetPath(e)).ToList();

    // An item's power (RatingLookup into the BaseItemRating curves, by level): squads add these up for expeditions.
    if (properties?["RatingLookup"]?["RowName"]?.GetValue<string>() is { } ratingRow and not "None"
        && properties["RatingLookup"]?["CurveTable"]?["ObjectName"]?.GetValue<string>() == "CurveTable'BaseItemRating'")
        ((SortedDictionary<string, object>)items[templateId])["rating"] = ratingRow;

    // Expeditions (UFortExpeditionItemDefinition): how long they run and stay on offer, their power range, and the
    // ExpeditionRecipes row with their cost, reward and required vehicle tag.
    if (export.ExportType == "FortExpeditionItemDefinition")
    {
        expeditions[templateId] = new SortedDictionary<string, object>(StringComparer.Ordinal)
        {
            ["durationMinutes"] = properties?["ExpeditionDuration_Minutes"]?.GetValue<double>() ?? 0,
            ["expirationMinutes"] = properties?["ExpeditionExpirationDuration_Minutes"]?.GetValue<double>() ?? 0,
            ["basePower"] = properties?["BaseTargetPowerRating"]?.GetValue<int>() ?? 0,
            ["tierFactor"] = properties?["TierFactor"]?.GetValue<int>() ?? 0,
            ["powerClamp"] = properties?["MaxTargetPowerClamp"]?.GetValue<int>() ?? 0,
            ["recipe"] = properties?["ExpeditionRules"]?["RowName"]?.GetValue<string>() ?? "",
            // The loot tier group Epic's server rolled the bonus criteria (expedition_criteria) from.
            ["criteriaTier"] = properties?["CriteriaRequirementsLootTier"]?.GetValue<string>() ?? "None"
        };
    }

    // Badges (UFortBadgeItemDefinition): what the MCP template says a badge earns (template export sub_5D1FD0):
    // static_cardpack_reward (BadgeCardPackReward) and static_item_rewards (ItemRewards, FFortItemQuantityPair
    // {ItemDefinition, Quantity}). The gameserver reports earned badges in EndPrimaryMission's earnedBadgeData.
    if (export.ExportType == "FortBadgeItemDefinition")
    {
        var badge = (SortedDictionary<string, object>)items[templateId];
        if (properties?["BadgeCardPackReward"] is { } packReward && AssetPath(packReward) is { Length: > 0 } packPath and not "None")
            badge["cardPackReward"] = assetTypes.TemplateId(ObjectPath(packPath));
        var itemRewards = (properties?["ItemRewards"] as JsonArray ?? []).OfType<JsonObject>()
            .Where(pair => pair["ItemDefinition"] is { } reward && AssetPath(reward) is { Length: > 0 } and not "None")
            .Select(pair => new SortedDictionary<string, object>(StringComparer.Ordinal)
            {
                ["templateId"] = assetTypes.TemplateId(ObjectPath(AssetPath(pair["ItemDefinition"]))),
                ["quantity"] = pair["Quantity"]?.GetValue<int>() ?? 0
            }).ToList();
        if (itemRewards.Count > 0) badge["itemRewards"] = itemRewards;
    }

    // Item caches (4.0's UFortItemCacheItemDefinition, a world item: Cache_EvolveTier_VR_Pickup_T01-T04,
    // Cache_Schematic_R/VR/SR_Pickup): the card pack a picked-up cache opens into (CardPackReward). The gameserver reports
    // the caches a player picked up in EndPrimaryMission's earnedItemCaches.
    if (export.ExportType == "FortItemCacheItemDefinition"
        && properties?["CardPackReward"] is { } cacheReward && AssetPath(cacheReward) is { Length: > 0 } cachePackPath and not "None")
        ((SortedDictionary<string, object>)items[templateId])["cardPackReward"] = assetTypes.TemplateId(ObjectPath(cachePackPath));

    // Account items level up and are recycled and evolved (UFortAccountItemDefinition): the XPAccountItemLevels and
    // XPAccountItemRewards curve rows, the MetaRecipes rows, and MaxLevel (UFortItemDefinition).
    if (properties?["LevelToXpHandle"]?["RowName"]?.GetValue<string>() is { } levelRow)
    {
        var item = (SortedDictionary<string, object>)items[templateId];
        item["levelCost"] = levelRow;
        if (properties["LevelToSacrificeXpHandle"]?["RowName"]?.GetValue<string>() is { } recycleRow) item["recycleXp"] = recycleRow;
        if (properties["SacrificeRecipe"]?["RowName"]?.GetValue<string>() is { } recycleRecipe) item["recycleRecipe"] = recycleRecipe;
        var conversions = (properties["ConversionRecipes"] as JsonArray)?.Select(r => r?["RowName"]?.GetValue<string>()).OfType<string>().ToList() ?? [];
        // 1.10 (CL 3790078) clears the conversions of the heroes it retires to unset rows ("None").
        if (conversions.Any(row => row != "None")) item["conversions"] = conversions;
        // From 1.10 (CL 3790078), the MetaRecipes row that raises the item's rarity (UpgradeRarityRecipeHandle,
        // UFortAccountItemDefinition::GetUpgradeRarityRecipe; UpgradeItemRarity).
        if (properties["UpgradeRarityRecipeHandle"]?["RowName"]?.GetValue<string>() is { } rarityRow and not "None") item["rarityUpgrade"] = rarityRow;
        item["maxLevel"] = properties["MaxLevel"]?.GetValue<int>() ?? 1;
    }

    // What an item is worth when sacrificed in an item transform (TransmogSacrificeRow -> TransmogSacrificePoints).
    if (properties?["TransmogSacrificeRow"] is { } sacrifice && sacrifice["RowName"]?.GetValue<string>() is { } sacrificeRow and not "None"
        && TableRows(sacrifice["DataTable"])[sacrificeRow]?["TransmogSacrificePoints"]?.GetValue<int>() is { } sacrificePoints)
        ((SortedDictionary<string, object>)items[templateId])["transmogPoints"] = sacrificePoints;

    // Transform keys (UFortConversionControlItemDefinition): the ConversionControlCosts row (the resource it takes and,
    // per EFortRarity, the points needed and how much of that resource), the skill tree tags that unlock it without
    // owning one, whether a use consumes it (the property defaults to false), and its loot tier group.
    if (export.ExportType == "FortConversionControlItemDefinition" && properties?["ConversionPointsToTierCosts"] is { } costHandle)
    {
        var costs = TableRows(costHandle["DataTable"])[costHandle["RowName"]!.GetValue<string>()]!;
        string[] rarityNames = ["Handmade", "Ordinary", "Sturdy", "Quality", "Fine", "Elegant", "Masterwork", "Epic", "Badass", "Legendary"];
        transmogKeys[templateId] = new SortedDictionary<string, object>(StringComparer.Ordinal)
        {
            ["requiredItem"] = costs["RequiredItem"] is { } required && AssetPath(required) is { Length: > 0 } requiredPath and not "None" ? assetTypes.TemplateId(requiredPath) : "",
            ["tiers"] = rarityNames.Select(rarity => new SortedDictionary<string, object>(StringComparer.Ordinal)
            {
                ["cost"] = costs[RarityNames.Column(rarity)]?["TierCost"]?.GetValue<int>() ?? -1,
                ["quantity"] = costs[RarityNames.Column(rarity)]?["RequiredItemQuantity"]?.GetValue<int>() ?? 0
            }).ToList(),
            ["catalysts"] = Strings(costs["RequiredCatalysts"]),
            ["consumed"] = properties["bConsumedOnConversion"]?.GetValue<bool>() ?? false,
            ["lootTierGroup"] = properties["LootTierGroup"]?.GetValue<string>() ?? ""
        };
    }

    // Quotas (UFortQuotaItemDefinition, Quota:RestXP): where the value starts, its cap, and how it refills.
    if (export.ExportType == "FortQuotaItemDefinition")
    {
        var item = (SortedDictionary<string, object>)items[templateId];
        item["startingValue"] = properties?["StartingValue"]?.GetValue<double>() ?? 0;
        item["maximumValue"] = properties?["MaximumValue"]?.GetValue<int>() ?? 0;
        item["rechargePerMinute"] = properties?["UnitsPerMinuteRechargeRate"]?.GetValue<double>() ?? 0;
        item["rechargeDelayMinutes"] = properties?["RechargeDelayMinutes"]?.GetValue<int>() ?? 0;
    }

    // Account consumables (UFortConsumableAccountItemDefinition, the XP boosts): who they can be used on.
    if (export.ExportType == "FortConsumableAccountItemDefinition")
    {
        var item = (SortedDictionary<string, object>)items[templateId];
        item["activateOnSelf"] = properties?["bCanActivateOnSelf"]?.GetValue<bool>() ?? true;
        item["activateOnOthers"] = properties?["bCanActivateOnOthers"]?.GetValue<bool>() ?? false;
    }

    // Storm shields and deployable bases (UFortCloudSaveItemDefinition): their level range and save ContentVersion.
    if (export.ExportType is "FortOutpostItemDefinition" or "FortDeployableBaseCloudSaveItemDefinition")
    {
        var item = (SortedDictionary<string, object>)items[templateId];
        item["minLevel"] = properties?["MinLevel"]?.GetValue<int>() ?? 1;
        item["maxLevel"] = properties?["MaxLevel"]?.GetValue<int>() ?? 1;
        item["contentVersion"] = properties?["ContentVersion"]?.GetValue<int>() ?? 0;
    }

    // Squad slots filter on these: TagFilter (defenders), bIsManager (survivor slot 0), RequiredGPTags (hero classes).
    if (export.ExportType is "FortHeroType" or "FortWorkerType" or "FortDefenderItemDefinition")
    {
        var character = new SortedDictionary<string, object>(StringComparer.Ordinal) { ["tags"] = Strings(properties?["GameplayTags"]) };
        var required = Strings(properties?["RequiredGPTags"]);
        if (required.Count > 0) character["requiredTags"] = required;
        if (properties?["bIsManager"]?.GetValue<bool>() == true) character["manager"] = true;
        // A hero's gender is its definition's (AFortPlayerState::SetHeroType sub_7B1BD0 takes HeroType->Gender). Only
        // the male heroes save it: UFortWorkerType's constructor (sub_5A62C0) makes Female the default.
        if (export.ExportType == "FortHeroType")
            character["gender"] = Enum(properties?["Gender"]) is { } heroGender and not "Invalid" ? heroGender : "Female";
        // Survivors (UFortWorkerType): what the definition fixes; the rest is rolled when one is granted.
        if (export.ExportType == "FortWorkerType")
        {
            if (Enum(properties?["Gender"]) is { } gender and not "Invalid") character["gender"] = gender;
            if (properties?["FixedPortrait"] is { } portrait && AssetPath(portrait) is { Length: > 0 } portraitPath and not "None") character["portrait"] = ObjectPath(portraitPath);
            if (Strings(properties?["FixedPersonalityTag"]) is [var personality, ..]) character["personality"] = personality;
            if (Strings(properties?["FixedSetBonusTag"]) is [var setBonus, ..]) character["setBonus"] = setBonus;
            if (Strings(properties?["ManagerSynergyTag"]) is [var synergy, ..]) character["managerSynergy"] = synergy;
        }
        characters[templateId] = character;
    }

    // The storm shield fabricator (UFortWorldItemDefinition): bHasDisintegrationValue, bUsesCraftingRecipeToGetDisintegrationValue
    // (class constructor defaults in ItemClasses) and FabricationValueOverride (-1, sub_5DB330). A recipe-valued item takes
    // its value from the schematic that makes it (Result, QuantityProduced 1 by default, and the CraftingRequirements row's
    // Requirements, which UFortSchematicItemDefinition::GetRequirements sub_5EB780 reads).
    if (profile == "theater" && (properties?["bHasDisintegrationValue"]?.GetValue<bool>() ?? ItemClasses.HasDisintegrationValue(export.ExportType)))
        disintegrationItems[templateId] = (properties?["bUsesCraftingRecipeToGetDisintegrationValue"]?.GetValue<bool>() ?? ItemClasses.UsesCraftingRecipeForDisintegration(export.ExportType),
            properties?["FabricationValueOverride"]?.GetValue<int>() ?? -1);
    // Recycling a world item in the backpack (UFortWorldItemDefinition::GetDisassemblyResults, 1.11 sub_6D8910): its
    // DisassembleRecipe row (DisassembleRecipes) and the share of the recipe's results it gives back at no and at full
    // durability, DisassembleDurabilityDegradeMin/MaxLootPercent (the class constructor's 0.2 and 0.8, sub_6CB730).
    if (profile == "theater" && properties?["DisassembleRecipe"]?["RowName"]?.GetValue<string>() is { } disassembleRow and not "None")
    {
        var item = (SortedDictionary<string, object>)items[templateId];
        item["disassembleRecipe"] = disassembleRow;
        item["disassembleLootPercent"] = new List<double>
        {
            Math.Round(properties["DisassembleDurabilityDegradeMinLootPercent"]?.GetValue<double>() ?? 0.2, 6),
            Math.Round(properties["DisassembleDurabilityDegradeMaxLootPercent"]?.GetValue<double>() ?? 0.8, 6)
        };
    }
    if (export.ExportType == "FortSchematicItemDefinition" && properties?["Result"] is { } schematicResult
        && AssetPath(schematicResult) is { Length: > 0 } resultPath and not "None"
        && properties["CraftingRequirements"] is { } craftingRequirements && craftingRequirements["RowName"]?.GetValue<string>() is { } craftingRow and not "None"
        && TableRows(craftingRequirements["DataTable"])[craftingRow] is { } craftingRequirementsRow)
        schematicRecipes.TryAdd(assetTypes.TemplateId(resultPath), (properties["QuantityProduced"]?.GetValue<int>() ?? 1,
            (craftingRequirementsRow["Requirements"]?.AsArray() ?? []).Select(r => (assetTypes.TemplateId(GamePath(r!["ItemDefinition"]!["ObjectPath"]!.GetValue<string>())), r["Count"]?.GetValue<int>() ?? 0)).ToList()));
    // Later schematics name a CraftingRecipe row (CraftingRecipes_New, FRecipe): what crafting one costs and makes
    // (UFortSchematicItemDefinition::GetRecipe, GetResultWorldItemDefinition, GetQuantityProduced), as the Save the
    // World backpack's CraftWorldItem crafts it from 1.11 (CL 3807424). upgrades.json holds the rows as craftingRecipes.
    if (export.ExportType == "FortSchematicItemDefinition" && properties?["CraftingRecipe"] is { } craftingRecipe
        && craftingRecipe["RowName"]?.GetValue<string>() is { } recipeRow and not "None"
        && TableRows(craftingRecipe["DataTable"])[recipeRow] is { } craftingRecipeRow)
    {
        ((SortedDictionary<string, object>)items[templateId])["craftingRecipe"] = recipeRow;
        craftingRecipes.TryAdd(recipeRow, new SortedDictionary<string, object>(StringComparer.Ordinal)
        {
            ["costs"] = Items(craftingRecipeRow["RecipeCosts"], assetTypes),
            ["results"] = Items(craftingRecipeRow["RecipeResults"], assetTypes),
            ["catalysts"] = Strings(craftingRecipeRow["RequiredCatalysts"])
        });
    }

    if (export.ExportType == "FortCardPackItemDefinition")
    {
        cardPacks[templateId] = new SortedDictionary<string, object>(StringComparer.Ordinal)
        {
            ["lootTierGroup"] = properties?["LootTierGroup"]?.GetValue<string>() ?? "",
            ["lootTier"] = properties?["LootTier"]?.GetValue<int>() ?? 0,
            ["choice"] = properties?["bIsChoicePack"]?.GetValue<bool>() ?? false,
            ["displayRarityLevel"] = properties?["DisplayRarityLevel"]?.GetValue<int>() ?? 0,
            ["rarity"] = Enum(properties?["Rarity"]) ?? "Ordinary",
            ["displayName"] = properties?["DisplayName"]?["SourceString"]?.GetValue<string>() ?? "",
            ["description"] = properties?["Description"]?["SourceString"]?.GetValue<string>() ?? "",
            // The store's offer metadata names the pack by asset (FortCatalogMeta.PackDefinition).
            ["path"] = $"{gamePath}.{export.Name}",
            // UFortCardPackItemDefinition's constructor sets bAutoOpenAsReward (sub_5A4290); only
            // CardPack_Bronze_Reward turns it off.
            ["autoOpenAsReward"] = properties?["bAutoOpenAsReward"]?.GetValue<bool>() ?? true
        };
    }
}

// The fabricator's goo values, as Epic's MCP had them in each world item template (UFortWorldItemDefinition's template export,
// sub_5FCE60): static_disintegration_value is the OutpostFabricatorData row (FortOutpostData::GetDisintegrationValueFromFabricatorData,
// sub_55CA90) or, for recipe items, the schematic's ingredients' values times their counts over QuantityProduced
// (CalculateDisintegrationValueFromRecipe, sub_5DE470); static_fabrication_value is FabricationValueOverride when it is set,
// else DisintegrationToFabricationRatio times the disintegration value. The fabricator's own numbers come from OutpostData's
// FabricatorBuildingData, whose constructor defaults (UFortOutpostData sub_54DDF0) are FabricationDuration 1,
// DisintegrationToFabricationRatio 3 and QuantumGooProductionTime 10.
// 10.10 (CL-7955722) took the fabricator out of the game: FortOutpostData has no FabricatorData (nor CraftingTableData) and
// UFortMcpProfileWorld no DisintegrateItems, FabricateItem or AbortDisintegration, so its fabricator.json has no goo values.
var outpostData = LoadExport(provider, JsonValue.Create("/Game/TheOutpost/OutpostData.OutpostData"), "FortOutpostData")["Properties"]!;
var fabricatorData = outpostData["FabricatorData"];
var fabricationRatio = fabricatorData?["DisintegrationToFabricationRatio"]?.GetValue<int>() ?? 3;
var tableValues = new Dictionary<string, int>(StringComparer.Ordinal);
foreach (var (_, row) in fabricatorData is null ? new JsonObject() : LoadRows(provider, fabricatorData["DefaultIngredientDisintergrationData"]))
{
    if (row?["ItemDefinition"] is { } rowItem && AssetPath(rowItem) is { Length: > 0 } rowPath and not "None")
        tableValues.TryAdd(assetTypes.TemplateId(rowPath), row["DisintegrationValue"]?.GetValue<int>() ?? 0);
}
var disintegrationValues = new Dictionary<string, int>(StringComparer.Ordinal);
int DisintegrationValue(string templateId, int depth)
{
    if (!disintegrationItems.TryGetValue(templateId, out var flags) || depth > 16) return 0;
    if (disintegrationValues.TryGetValue(templateId, out var known)) return known;
    var value = 0;
    if (!flags.FromRecipe) value = tableValues.GetValueOrDefault(templateId);
    else if (schematicRecipes.TryGetValue(templateId, out var recipe))
    {
        value = recipe.Costs.Sum(cost => cost.Count * DisintegrationValue(cost.TemplateId, depth + 1));
        if (recipe.Produced > 0) value /= recipe.Produced;
    }
    return disintegrationValues[templateId] = value;
}
var fabricatorValues = new SortedDictionary<string, object>(StringComparer.Ordinal);
foreach (var (templateId, flags) in disintegrationItems.Where(_ => fabricatorData is not null))
{
    var disintegration = DisintegrationValue(templateId, 0);
    fabricatorValues[templateId] = new SortedDictionary<string, object>(StringComparer.Ordinal)
    {
        ["disintegration"] = disintegration,
        ["fabrication"] = flags.FabricationOverride >= 0 ? flags.FabricationOverride : fabricationRatio * disintegration
    };
}
string OutpostTemplateId(JsonNode? definition) => $"Outpost:{AssetName(AssetPath(definition)).ToLowerInvariant()}";
var fabricator = fabricatorData is null ? new SortedDictionary<string, object>(StringComparer.Ordinal)
{
    ["postTemplateId"] = OutpostTemplateId(outpostData["OutpostUpgradeAndPrestigeData"]?["ItemDefinition"]),
    ["values"] = fabricatorValues
} : new SortedDictionary<string, object>(StringComparer.Ordinal)
{
    ["fabricatorTemplateId"] = OutpostTemplateId(fabricatorData["ItemDefinition"]),
    ["postTemplateId"] = OutpostTemplateId(outpostData["OutpostUpgradeAndPrestigeData"]?["ItemDefinition"]),
    ["fabricationDuration"] = fabricatorData["FabricationDuration"]?.GetValue<double>() ?? 1,
    ["fabricationRatio"] = fabricationRatio,
    ["quantumGooProductionTime"] = fabricatorData["QuantumGooProductionTime"]?.GetValue<int>() ?? 10,
    ["quantumGooCapacityPerLevel"] = (fabricatorData["QuantumGooCapacityPerLevel"] as JsonArray)?.Select(v => v!.GetValue<int>()).ToList() ?? [],
    ["alwaysAvailable"] = (fabricatorData["AlwaysAvailableFabricationItems"] as JsonArray)?.Select(v => assetTypes.TemplateId(AssetPath(v))).Distinct().ToList() ?? [],
    ["values"] = fabricatorValues
};

// The client calls the schedule without a token "Default" and looks rows up by the name "%d".
var dailyRewards = new List<SortedDictionary<string, object>>();
// 10.10 (CL-7955722) split UFortGameData in four (DefaultGame.ini GameDataNameCommon, GameDataNameCosmetics, GameDataNameSTW and
// GameDataNameBR: Balance/DefaultGameDataCommon, a FortGameData, and DefaultGameDataCosmetics, DefaultGameDataSTW and
// DefaultGameDataBR, a GameDataCosmetics, GameDataSTW and GameDataBR), each property under its old name in one of them, so
// their properties together are DefaultGameData's.
JsonNode gameData;
if (provider.TryLoadPackage("FortniteGame/Content/Balance/DefaultGameData.uasset", out var gameDataPackage))
    gameData = JsonNode.Parse(JsonConvert.SerializeObject(gameDataPackage.GetExports().First(e => e.ExportType == "FortGameData")))!;
else
{
    var splitProperties = new JsonObject();
    foreach (var (name, type) in new[] { ("DefaultGameDataCommon", "FortGameData"), ("DefaultGameDataCosmetics", "GameDataCosmetics"), ("DefaultGameDataSTW", "GameDataSTW"), ("DefaultGameDataBR", "GameDataBR") })
    {
        if (!provider.TryLoadPackage(ContentPaths.ToFile($"/Game/Balance/{name}") + ".uasset", out var splitPackage))
            throw new InvalidOperationException($"neither DefaultGameData nor {name} found");
        var split = JsonNode.Parse(JsonConvert.SerializeObject(splitPackage.GetExports().First(e => e.ExportType == type)))!;
        foreach (var (key, value) in split["Properties"]?.AsObject() ?? new JsonObject())
            if (!splitProperties.ContainsKey(key)) splitProperties[key] = value?.DeepClone();
    }
    gameData = new JsonObject { ["Properties"] = splitProperties };
}
// DefaultGameData holds the schedules up to 1.2; 1.7.2 moved them to their own asset
// (Balance/DailyRewardScheduleDefinitions, UFortDailyRewardScheduleDefinitions Schedules), which also names each one.
var scheduleSource = gameData["Properties"]?["DailyRewardSchedules"];
var schedules = scheduleSource is JsonObject
    ? LoadExport(provider, scheduleSource, "FortDailyRewardScheduleDefinitions")["Properties"]?["Schedules"]?.AsArray()
    : scheduleSource?.AsArray();
foreach (var schedule in schedules ?? [])
{
    var tokenPath = schedule!["EnablingToken"] is null ? "" : AssetPath(schedule["EnablingToken"]);
    var tablePath = schedule["Rewards"]!["ObjectPath"]!.GetValue<string>().Split('.')[0];
    if (!provider.TryLoadPackage(tablePath + ".uasset", out var tablePackage)) throw new InvalidOperationException($"{tablePath} not found");
    var rows = JsonNode.Parse(JsonConvert.SerializeObject(tablePackage.GetExports().First(e => e.ExportType == "DataTable")))!["Rows"]!.AsObject();
    if (!rows.Select(r => r.Key).OrderBy(int.Parse).SequenceEqual(Enumerable.Range(0, rows.Count).Select(i => i.ToString())))
        throw new InvalidOperationException($"{tablePath} rows are not named 0..{rows.Count - 1}");

    var entry = new SortedDictionary<string, object>(StringComparer.Ordinal)
    {
        ["name"] = tokenPath is "" or "None" ? "Default" : AssetName(tokenPath),
        ["rewards"] = rows.OrderBy(r => int.Parse(r.Key)).Select(r => new SortedDictionary<string, object>(StringComparer.Ordinal)
        {
            ["templateId"] = assetTypes.TemplateId(AssetPath(r.Value!["ItemDefinition"])),
            ["quantity"] = r.Value["ItemCount"]?.GetValue<int>() ?? 1,
            ["major"] = r.Value["bIsMajorReward"]?.GetValue<bool>() ?? false
        }).ToList()
    };
    if (tokenPath is not ("" or "None")) entry["token"] = assetTypes.TemplateId(tokenPath);
    dailyRewards.Add(entry);
}

// The hero a new account starts with (UFortGameData DefaultHero: HID_Commando_GrenadeGun_UC_T01, DefaultHeroName
// "Ramirez").
var newAccount = new SortedDictionary<string, object>(StringComparer.Ordinal)
{
    ["defaultHero"] = assetTypes.TemplateId(AssetPath(gameData["Properties"]!["DefaultHero"]))
};

// Survivor personalities (with each gender's portraits) and set bonuses, from MyFortData (Balance/HomebaseData,
// UMyTownData): what a new survivor is rolled from.
var townData = LoadExport(provider, gameData["Properties"]!["MyFortData"], "MyTownData")["Properties"]!;
var workerData = new SortedDictionary<string, object>(StringComparer.Ordinal)
{
    ["personalities"] = (townData["WorkerPersonalities"]?.AsArray() ?? []).Select(entry => new SortedDictionary<string, object>(StringComparer.Ordinal)
    {
        ["tag"] = Strings(entry!["PersonalityTypeTag"]).FirstOrDefault() ?? "",
        ["weight"] = entry["SelectionWeight"]?.GetValue<double>() ?? 1,
        ["genders"] = (entry["GenderData"]?.AsArray() ?? []).Select(gender => new SortedDictionary<string, object>(StringComparer.Ordinal)
        {
            ["gender"] = Enum(gender!["Gender"]) ?? "",
            ["weight"] = gender["SelectionWeight"]?.GetValue<double>() ?? 1,
            ["portraits"] = (gender["PotraitData"]?.AsArray() ?? []).Select(portrait => new SortedDictionary<string, object>(StringComparer.Ordinal)
            {
                ["portrait"] = ObjectPath(AssetPath(portrait!["Portrait"])),
                ["weight"] = portrait["SelectionWeight"]?.GetValue<double>() ?? 1
            }).ToList()
        }).ToList()
    }).ToList(),
    ["setBonuses"] = (townData["WorkerSetBonuses"]?.AsArray() ?? []).Select(entry => new SortedDictionary<string, object>(StringComparer.Ordinal)
    {
        ["tag"] = Strings(entry!["SetBonusTypeTag"]).FirstOrDefault() ?? "",
        ["weight"] = entry["SelectionWeight"]?.GetValue<double>() ?? 1,
        ["name"] = entry["DisplayName"]?["SourceString"]?.GetValue<string>() ?? "",
        ["requiredWorkers"] = entry["RequiredWorkersCount"]?.GetValue<int>() ?? 0
    }).ToList()
};

// The skill tree and squads come from the homebase manager DefaultGameData points at.
var manager = LoadExport(provider, gameData["Properties"]!["HomebaseManager"], "FortHomebaseManager")["Properties"]!;

// Banners: the editor lists the profile0 items HomebaseBannerIcon:<row> and HomebaseBannerColor:<row> the player owns
// (UFortBannerUtilities::GetBannerIconsForCategory), by the rows' categories. 2.4.2 (CL 3870737) moved the tables from
// the homebase manager (HomebaseBannerIconData, HomebaseBannerColorData) to DefaultGameData (UFortGameData
// BannerIconData, BannerColorData). 14.20 (CL 14354056) names no icon table any more: its icons are items, a FortHomebaseBannerIconItemDefinition
// each in Items/BannerIcons, by 14.10's row names, with the category row in Category.
SortedDictionary<string, string> BannerIconItems()
{
    var icons = new SortedDictionary<string, string>(StringComparer.Ordinal);
    foreach (var file in provider.Files.Values.Where(f => ContentPaths.IsContent(f.Path, "Items/BannerIcons/")
        && f.Extension.Equals("uasset", StringComparison.OrdinalIgnoreCase)))
    {
        if (!provider.TryLoadPackage(file.Path, out var package)) continue;
        foreach (var export in package.GetExports().Where(e => e.ExportType == "FortHomebaseBannerIconItemDefinition"))
            icons[export.Name] = JsonNode.Parse(JsonConvert.SerializeObject(export))!["Properties"]?["Category"]?["RowName"]?.GetValue<string>() ?? "";
    }
    if (icons.Count == 0) throw new InvalidOperationException("No banner icons: neither a table nor items");
    return icons;
}
var bannerIconData = manager["HomebaseBannerIconData"] ?? gameData["Properties"]!["BannerIconData"];
SortedDictionary<string, string> BannerRows(JsonObject rows) =>
    new(rows.ToDictionary(r => r.Key, r => r.Value!["CategoryRowName"]?.GetValue<string>() ?? ""), StringComparer.Ordinal);
var banners = new SortedDictionary<string, object>(StringComparer.Ordinal)
{
    ["icons"] = bannerIconData is null ? BannerIconItems() : BannerRows(LoadRows(provider, bannerIconData)),
    ["colors"] = BannerRows(LoadRows(provider, manager["HomebaseBannerColorData"] ?? gameData["Properties"]!["BannerColorData"]))
};
// A banner icon as a reward is a token from 9.40 on (FortBannerTokenType, Athena/Items/BannerToken, its BannerIconTemplateName
// "HomebaseBannerIcon:<row>"): challenges give it (BannerToken_005_BlackMonday), from 11.10 the Battle Pass too. Each token's row.
var bannerTokens = new SortedDictionary<string, string>(StringComparer.Ordinal);
foreach (var file in provider.Files.Values.Where(f => f.Extension == "uasset" && f.Path.StartsWith("FortniteGame/Content/Athena/Items/BannerToken/", StringComparison.OrdinalIgnoreCase)))
{
    if (!provider.TryLoadPackage(file.Path, out var package)) continue;
    foreach (var export in package.GetExports().Where(e => e.ExportType == "FortBannerTokenType"))
    {
        var icon = JsonNode.Parse(JsonConvert.SerializeObject(export))!["Properties"]?["BannerIconTemplateName"]?.GetValue<string>();
        if (icon is not null) bannerTokens[export.Name.ToLowerInvariant()] = icon[(icon.IndexOf(':') + 1)..];
    }
}
if (bannerTokens.Count > 0) banners["tokens"] = bannerTokens;
var nodes = new SortedDictionary<string, object>(StringComparer.Ordinal);
// What a node unlocks are the gameplay tags its effect rows grant (HomebaseNodeGameplayEffectDataTable
// GrantedTagsContainer): Unlocks.Class.*, Unlocks.Recycler.*, Evolution.*, Expedition.* and so on.
var nodeEffects = LoadRows(provider, manager["HomebaseNodeGameplayEffectDataTable"]);
// 6.30 (CL 4573096, Update v6.30's Save the World front end) drops the skill and research trees: its homebase manager
// names no HomebaseNodeDataTable or HomebaseNodePageDataTable (its effect rows are CommandConsole_GEImporter_NewSkillTree,
// and a ResearchSystemUpgradesTable is new). Its nodes are items, FortHomebaseNodeItemDefinition assets in
// Items/HomebaseNodes (HomebaseNode:<asset>): the Upgrades page's SkillTree_*, the quests' QuestReward_* and the account
// levels' CommanderLevel_*, StartNode_CommandCenter among them. Each has LevelData, one FHomebaseNodeLevelData per level
// (DisplayDataId, MinCommanderLevel, Cost, GameplayEffectRowNames, AbilityKit, UnlockedSquadSlots), and a DisplayType
// (EHomebaseNodeType). A node's first level stands in for a skill tree row (what owning the node gives), and every level
// is written as `levels`. No node has prerequisites, quests or a page any more.
var nodeRows = new List<(string Id, JsonNode Row)>();
var nodeLevels = new Dictionary<string, JsonArray>(StringComparer.Ordinal);
var nodeDisplayTypes = new Dictionary<string, string>(StringComparer.Ordinal);
if (manager["HomebaseNodeDataTable"] is not null)
{
    foreach (var (id, row) in LoadRows(provider, manager["HomebaseNodeDataTable"])) nodeRows.Add((id, row!));
}
else
{
    foreach (var file in provider.Files.Values.Where(f => ContentPaths.IsContent(f.Path, "Items/HomebaseNodes/")
        && f.Extension.Equals("uasset", StringComparison.OrdinalIgnoreCase)).OrderBy(f => f.Path, StringComparer.Ordinal))
    {
        if (!provider.TryLoadPackage(file.Path, out var package)) continue;
        var name = file.NameWithoutExtension;
        var export = package.GetExports().FirstOrDefault(e => e.ExportType == "FortHomebaseNodeItemDefinition" && e.Name.Equals(name, StringComparison.OrdinalIgnoreCase));
        if (export is null) continue;
        var properties = JsonNode.Parse(JsonConvert.SerializeObject(export))!["Properties"];
        var levels = properties?["LevelData"]?.AsArray() ?? [];
        if (levels.Count == 0) continue;
        nodeRows.Add((name, levels[0]!));
        nodeLevels[name] = levels;
        // Unset is the enum's first value, Gadget (the Upgrades page's gadgets: SkillTree_Airstrike, _SupplyDrop...).
        nodeDisplayTypes[name] = Enum(properties!["DisplayType"]) ?? "Gadget";
    }
}
List<string> NodeTags(JsonNode row) => Strings(row["GameplayEffectRowNames"])
    .SelectMany(effect => Strings(nodeEffects[effect]?["GrantedTagsContainer"]))
    .Distinct(StringComparer.Ordinal).OrderBy(tag => tag, StringComparer.Ordinal).ToList();
List<SortedDictionary<string, object>> NodeCost(JsonNode row) => (row["Cost"]?.AsArray() ?? []).Select(c => new SortedDictionary<string, object>(StringComparer.Ordinal)
{
    ["templateId"] = ItemAndCountTemplateId(c!, assetTypes),
    ["quantity"] = c["Quantity"]?.GetValue<int>() ?? 0
}).ToList();
List<SortedDictionary<string, object>> NodeSquadSlots(JsonNode row) => (row["UnlockedSquadSlots"]?.AsArray() ?? []).Select(slot => new SortedDictionary<string, object>(StringComparer.Ordinal)
{
    ["squadId"] = slot!["SquadId"]!.GetValue<string>(),
    ["slot"] = slot["SquadSlotIndex"]?.GetValue<int>() ?? 0
}).ToList();
foreach (var (id, row) in nodeRows)
{
    var node = new SortedDictionary<string, object>(StringComparer.Ordinal);
    var grantedTags = NodeTags(row);
    if (grantedTags.Count > 0) node["tags"] = grantedTags;
    var cost = NodeCost(row);
    if (cost.Count > 0) node["cost"] = cost;
    if (nodeLevels.TryGetValue(id, out var levelData))
    {
        node["displayType"] = nodeDisplayTypes[id];
        node["levels"] = levelData.Select(level =>
        {
            var entry = new SortedDictionary<string, object>(StringComparer.Ordinal)
            {
                ["minCommanderLevel"] = level!["MinCommanderLevel"]?.GetValue<int>() ?? 0,
                ["effects"] = Strings(level["GameplayEffectRowNames"])
            };
            if (NodeTags(level) is { Count: > 0 } levelTags) entry["tags"] = levelTags;
            if (NodeCost(level) is { Count: > 0 } levelCost) entry["cost"] = levelCost;
            if (NodeSquadSlots(level) is { Count: > 0 } levelSlots) entry["squadSlots"] = levelSlots;
            var kit = level["AbilityKit"]?["AssetPathName"]?.GetValue<string>() ?? "None";
            if (kit != "None") entry["abilityKit"] = assetTypes.TemplateId(kit);
            return entry;
        }).ToList();
    }
    var prerequisites = (row["OR_Prerequisites"]?.AsArray() ?? []).Select(group => (group!["AND_Prerequisites"]?.AsArray() ?? []).Select(a =>
    {
        var nodeId = a!["NodeInstanceId"]?.GetValue<string>() ?? "None";
        return nodeId != "None"
            ? new SortedDictionary<string, object>(StringComparer.Ordinal) { ["node"] = nodeId }
            : new SortedDictionary<string, object>(StringComparer.Ordinal)
            {
                ["page"] = a["PrereqPageId"]?.GetValue<string>() ?? "None",
                ["nodeType"] = Enum(a["PrereqNodeType"]) ?? "Invalid",
                ["min"] = a["MinOwnedNodesRequiredFromPrereqPage"]?.GetValue<int>() ?? 0
            };
    }).ToList()).ToList();
    if (prerequisites.Count > 0) node["prerequisites"] = prerequisites;
    var questRequirements = (row["QuestTemplateRequirements"]?.AsArray() ?? []).Select(q => AssetName(AssetPath(q)).ToLowerInvariant()).ToList();
    if (questRequirements.Count > 0) node["quests"] = questRequirements;
    var squadSlots = (row["UnlockedSquadSlots"]?.AsArray() ?? []).Select(slot => new SortedDictionary<string, object>(StringComparer.Ordinal)
    {
        ["squadId"] = slot!["SquadId"]!.GetValue<string>(),
        ["slot"] = slot["SquadSlotIndex"]?.GetValue<int>() ?? 0
    }).ToList();
    if (squadSlots.Count > 0) node["squadSlots"] = squadSlots;
    nodes[id] = node;
}
var pages = new SortedDictionary<string, object>(StringComparer.Ordinal);
if (manager["HomebaseNodePageDataTable"] is not null)
{
    foreach (var (id, row) in LoadRows(provider, manager["HomebaseNodePageDataTable"])) pages[id] = Strings(row!["NodeList"]);
}

// Research points come from a resource collector (UFortCollectedResourceItem, profile0 CollectedResource:<X>). The
// client's rate and capacity for it are the homebase attributes rate_per_second_collector_<X> and
// max_capacity_collector_<X> (UHomeBaseContext::GetResourceCollectorRateInfo, sub_5C03D0: <X> is the collector's
// template id after the ':'), and the research wallet's cap is ResearchPointMaxBonus (WarehouseCollectorSubWidget
// enables Collect only below it). All three are FortHomebaseSet attributes that skill tree nodes raise through their
// effect rows (Additive), and the VIP account buff doubles the rate (Buff_DoubleResearchPointRate, Multiplicitive).
const string ratePrefix = "rate_per_second_collector_", capacityPrefix = "max_capacity_collector_", walletAttribute = "ResearchPointMaxBonus";
static bool ResearchAttribute(string attribute) => attribute.StartsWith(ratePrefix) || attribute.StartsWith(capacityPrefix) || attribute == walletAttribute;
var researchNodes = new SortedDictionary<string, SortedDictionary<string, double>>(StringComparer.Ordinal);
foreach (var (id, row) in nodeRows)
{
    foreach (var effect in Strings(row["GameplayEffectRowNames"]))
    {
        var modifier = nodeEffects[effect];
        var attribute = modifier?["Attribute"]?["AttributeName"]?.GetValue<string>() ?? "";
        if (!ResearchAttribute(attribute)) continue;
        if (Enum(modifier!["Operation"]) != "Additive") throw new InvalidOperationException($"{effect} is not additive");
        var sums = researchNodes.TryGetValue(id, out var existing) ? existing : researchNodes[id] = new(StringComparer.Ordinal);
        sums[attribute] = (sums.TryGetValue(attribute, out var sum) ? sum : 0) + modifier["Magnitude"]!.GetValue<double>();
    }
}
// The item limits (UFortHomebaseManager's FortHomebaseSet attributes, raised by skill tree node effect rows): the account
// vault's InventorySizeBonus (UFortInventoryContext GetVaultItemLimit, sub_2BEF5B0: the attribute plus the account
// inventory bonus tokens), the backpack's WorldInventorySizeBonus and the storage vault's StorageInventorySizeBonus.
string[] inventoryAttributes = ["InventorySizeBonus", "WorldInventorySizeBonus", "StorageInventorySizeBonus"];
var inventoryNodes = new SortedDictionary<string, SortedDictionary<string, double>>(StringComparer.Ordinal);
foreach (var (id, row) in nodeRows)
{
    foreach (var effect in Strings(row["GameplayEffectRowNames"]))
    {
        var modifier = nodeEffects[effect];
        var attribute = modifier?["Attribute"]?["AttributeName"]?.GetValue<string>() ?? "";
        if (!inventoryAttributes.Contains(attribute)) continue;
        if (Enum(modifier!["Operation"]) != "Additive") throw new InvalidOperationException($"{effect} is not additive");
        var sums = inventoryNodes.TryGetValue(id, out var existing) ? existing : inventoryNodes[id] = new(StringComparer.Ordinal);
        sums[attribute] = (sums.TryGetValue(attribute, out var sum) ? sum : 0) + modifier["Magnitude"]!.GetValue<double>();
    }
}
// Account buffs that raise them (BuffEffects modifiers, Additive), e.g. Buff_World_Inventory_20.
var inventoryBuffs = new SortedDictionary<string, SortedDictionary<string, double>>(StringComparer.Ordinal);
foreach (var (buff, effects) in accountBuffEffects)
{
    foreach (var effect in effects)
    {
        if (!provider.TryLoadPackage(PackageFile(JsonValue.Create(effect)), out var package)) continue;
        var defaults = JsonNode.Parse(JsonConvert.SerializeObject(package.GetExports().First(e => e.Name.StartsWith("Default__"))))!["Properties"];
        foreach (var modifier in defaults?["Modifiers"]?.AsArray() ?? [])
        {
            var attribute = modifier!["Attribute"]?["AttributeName"]?.GetValue<string>() ?? "";
            if (!inventoryAttributes.Contains(attribute)) continue;
            if (Enum(modifier["ModifierOp"]) is not (null or "Additive")) throw new InvalidOperationException($"{effect} is not additive");
            var sums = inventoryBuffs.TryGetValue(buff, out var existing) ? existing : inventoryBuffs[buff] = new(StringComparer.Ordinal);
            sums[attribute] = (sums.TryGetValue(attribute, out var sum) ? sum : 0) + modifier["ModifierMagnitude"]!["ScalableFloatMagnitude"]!["Value"]!.GetValue<double>();
        }
    }
}
var researchBuffs = new SortedDictionary<string, SortedDictionary<string, double>>(StringComparer.Ordinal);
foreach (var (buff, effects) in accountBuffEffects)
{
    foreach (var effect in effects)
    {
        if (!provider.TryLoadPackage(PackageFile(JsonValue.Create(effect)), out var package)) continue;
        var defaults = JsonNode.Parse(JsonConvert.SerializeObject(package.GetExports().First(e => e.Name.StartsWith("Default__"))))!["Properties"];
        foreach (var modifier in defaults?["Modifiers"]?.AsArray() ?? [])
        {
            var attribute = modifier!["Attribute"]?["AttributeName"]?.GetValue<string>() ?? "";
            if (!ResearchAttribute(attribute)) continue;
            if (Enum(modifier["ModifierOp"]) != "Multiplicitive") throw new InvalidOperationException($"{effect} is not multiplicative");
            var factors = researchBuffs.TryGetValue(buff, out var existing) ? existing : researchBuffs[buff] = new(StringComparer.Ordinal);
            factors[attribute] = modifier["ModifierMagnitude"]!["ScalableFloatMagnitude"]!["Value"]!.GetValue<double>();
        }
    }
}
// Each collector the rate attributes name. Its payout is <X> with its first '_' back to ':' (the attributes spell the
// payout's template id that way: Token_collectionresource_nodegatetoken01); the wallet cap is the research one when
// the payout is the research point token (UFortHomebaseManager ResearchPointItemDefinition).
var collectors = new SortedDictionary<string, object>(StringComparer.Ordinal);
foreach (var name in researchNodes.Values.SelectMany(sums => sums.Keys).Where(a => a.StartsWith(ratePrefix)).Distinct())
{
    var suffix = name[ratePrefix.Length..];
    var payout = suffix[..suffix.IndexOf('_')] + ":" + suffix[(suffix.IndexOf('_') + 1)..];
    var collector = new SortedDictionary<string, object>(StringComparer.Ordinal)
    {
        ["payout"] = payout, ["rateAttribute"] = name, ["capacityAttribute"] = capacityPrefix + suffix
    };
    if (payout.Equals("Token:collectionresource_nodegatetoken01", StringComparison.OrdinalIgnoreCase)) collector["walletAttribute"] = walletAttribute;
    collectors[$"CollectedResource:{suffix}"] = collector;
}

var squads = new SortedDictionary<string, object>(StringComparer.Ordinal);
foreach (var (id, row) in LoadRows(provider, manager["HomebaseSquadDataTable"]))
{
    squads[id] = new SortedDictionary<string, object>(StringComparer.Ordinal)
    {
        ["type"] = Enum(row!["SquadType"]) ?? "",
        ["slots"] = (row["CrewSlots"]?.AsArray() ?? []).Select(slot => new SortedDictionary<string, object>(StringComparer.Ordinal)
        {
            ["types"] = Strings(slot!["ValidSlottableItemTypes"]).Select(t => t.Split("::").Last()).ToList(),
            ["tags"] = Strings(slot["TagFilter"])
        }).ToList()
    };
}

// Objective stat rows ({type, targetTags, condition, templateId, sourceTags, contextTags}) by row name. 11.30 (CL 10708866)
// replaces FortQuestObjectiveStatTableRow's TargetTags, SourceTags and ContextTags strings with the tag containers
// TargetTagContainer, SourceTagContainer and ContextTagContainer; their tags are written as the strings were, comma-joined.
// A CompositeDataTable (12.00's Athena/Items/Quests/AthenaCompositeObjectiveStatTable_Master) has the rows of its
// ParentTables, a later parent's row over an earlier one's, as UCompositeDataTable::UpdateCachedRowMap builds them.
static string RowTags(JsonNode row, string name) =>
    row[name] is JsonArray container
        ? string.Join(",", container.Select(tag => tag is JsonObject o ? o["TagName"]?.GetValue<string>() : tag?.GetValue<string>()).Where(tag => !string.IsNullOrEmpty(tag)))
        : row[name.Replace("TagContainer", "Tags")]?.GetValue<string>().Trim() ?? "";
JsonObject StatTableRows(JsonNode reference)
{
    var file = PackageFile(reference);
    if (!provider.TryLoadPackage(file, out var package)) throw new InvalidOperationException($"{file} not found");
    var table = JsonNode.Parse(JsonConvert.SerializeObject(package.GetExports().First(e => e.ExportType.EndsWith("DataTable"))))!;
    var rows = new JsonObject();
    foreach (var parent in table["Properties"]?["ParentTables"]?.AsArray() ?? [])
        foreach (var (id, row) in StatTableRows(parent!)) rows[id] = row?.DeepClone();
    foreach (var (id, row) in table["Rows"]?.AsObject() ?? []) rows[id] = row?.DeepClone();
    return rows;
}
SortedDictionary<string, object> ObjectiveStatRows(JsonNode table)
{
    var stats = new SortedDictionary<string, object>(StringComparer.Ordinal);
    foreach (var (id, row) in StatTableRows(table))
    {
        var stat = new SortedDictionary<string, object>(StringComparer.Ordinal)
        {
            ["type"] = Enum(row!["Type"]) ?? "",
            ["targetTags"] = RowTags(row, "TargetTagContainer"),
            ["condition"] = row["Condition"]?.GetValue<string>() ?? "",
            ["templateId"] = row["TemplateId"]?.GetValue<string>() ?? ""
        };
        // Who did it (Class.IsCommando, Stat.Source.OnCriticalMission) and where (Stat.Theater.PvE02), when the row says.
        if (RowTags(row, "SourceTagContainer") is { Length: > 0 } sourceTags) stat["sourceTags"] = sourceTags;
        if (RowTags(row, "ContextTagContainer") is { Length: > 0 } contextTags) stat["contextTags"] = contextTags;
        stats[id.ToLowerInvariant()] = stat;
    }
    return stats;
}
var objectiveStats = ObjectiveStatRows(JsonValue.Create("/Game/Quests/ObjectiveStatTable.ObjectiveStatTable"));
// 3.0 (CL 3901517) adds Battle Royale's own table, Athena/Items/Quests/AthenaObjectiveStatTable, which its challenge
// bundles' quests count most of their objectives by (land_location_*, damage_athena_player_*, visit_location_*).
var athenaObjectiveStats = provider.Files.ContainsKey("FortniteGame/Content/Athena/Items/Quests/AthenaObjectiveStatTable.uasset")
    ? ObjectiveStatRows(JsonValue.Create("/Game/Athena/Items/Quests/AthenaObjectiveStatTable.AthenaObjectiveStatTable")) : [];

// Pieces a theater is built from: zone themes (map tiles), mission generators and mission difficulty rows.
var zoneThemes = new SortedDictionary<string, object>(StringComparer.Ordinal);
var missionGenerators = new SortedDictionary<string, object>(StringComparer.Ordinal);
foreach (var file in provider.Files.Values.Where(f => f.Extension == "uasset" &&
    (ContentPaths.IsContent(f.Path, "World/ZoneThemes/") ||
     ContentPaths.IsContent(f.Path, "World/MissionGens/"))))
{
    if (!provider.TryLoadPackage(file, out var package)) continue;
    var exports = package.GetExports().ToList();
    var generated = exports.FirstOrDefault(e => e.ExportType == "BlueprintGeneratedClass");
    var defaults = exports.FirstOrDefault(e => e.Name.StartsWith("Default__"));
    if (generated is null || defaults is null) continue;
    var classPath = ContentPaths.ToGame(file.PathWithoutExtension) + "." + generated.Name;
    var props = JsonNode.Parse(JsonConvert.SerializeObject(defaults))!["Properties"] ?? new JsonObject();
    // A container's class names its parent as Super alone, a pak's as SuperStruct too.
    var generatedClass = JsonNode.Parse(JsonConvert.SerializeObject(generated))!;
    var parent = (generatedClass["SuperStruct"] ?? generatedClass["Super"])?["ObjectName"]?.GetValue<string>() ?? "";
    parent = parent.Split('\'').ElementAtOrDefault(1) ?? "";

    if (file.Path.Contains("/ZoneThemes/", StringComparison.OrdinalIgnoreCase))
    {
        if (!generated.Name.StartsWith("BP_ZT_", StringComparison.OrdinalIgnoreCase)) continue;
        var theme = new SortedDictionary<string, object>(StringComparer.Ordinal) { ["parent"] = parent };
        if (props["TheaterMapTileClass"] is { } tile) theme["tileClass"] = AssetPath(tile).Split('.')[0]; // the package, as for primaryMission below
        if (props["ZoneName"]?["SourceString"]?.GetValue<string>() is { } zoneName) theme["name"] = zoneName;
        var validDifficulties = (props["DifficultyProperties"]?.AsArray() ?? [])
            .SelectMany(d => d!["ValidDifficulties"]?.AsArray() ?? [])
            .Select(d => d!["RowName"]!.GetValue<string>())
            .Distinct().ToList();
        if (validDifficulties.Count > 0) theme["difficulties"] = validDifficulties;
        var zoneTags = Strings(props["ZoneTags"]);
        if (zoneTags.Count > 0) theme["tags"] = zoneTags;
        // Storm shields: the outpost item a player needs to enter (UFortMatchmakingContext::EnterOutpost).
        if (props["CloudSaveItemDefinition"] is { } cloudSave) theme["cloudSaveItem"] = assetTypes.TemplateId(AssetPath(cloudSave));
        zoneThemes[classPath] = theme;
    }
    else
    {
        var generator = new SortedDictionary<string, object>(StringComparer.Ordinal) { ["parent"] = parent };
        // The mission's package: 4.16 gives the soft reference without its object name, 4.19 (1.10) with it.
        if (props["PrimaryMissionInfo"] is { } primary) generator["primaryMission"] = AssetPath(primary).Split('.')[0];
        missionGenerators[classPath] = generator;
    }
}

// The primary missions the generators run, with their MissionTags: the Stat.Mission.Primary.* tags that quest objectives
// (ObjectiveStatTable TargetTags) count a won mission by.
// 3.6 (CL-4019403) cooks most FortMissionInfo assets out of the client's paks (server-only, as 1.10's AIDirector): its
// generators still name them, so an earlier build's world.json (a fifth argument: its extraction folder) gives the tags of
// the missions these paks lack.
var primaryMissions = new SortedDictionary<string, object>(StringComparer.Ordinal);
var earlierPrimaryMissions = args.Length > 4 && File.Exists(Path.Combine(args[4], "world.json"))
    ? JsonNode.Parse(File.ReadAllText(Path.Combine(args[4], "world.json")))?["primaryMissions"] as JsonObject : null;
var missionsFromEarlier = new List<string>();
foreach (var missionPath in missionGenerators.Values.Cast<SortedDictionary<string, object>>()
    .Select(generator => generator.TryGetValue("primaryMission", out var primary) ? primary as string : null)
    .OfType<string>().Distinct())
{
    var packagePath = ContentPaths.ToFile(missionPath.Split('.')[0]) + ".uasset";
    if (!provider.TryLoadPackage(packagePath, out var missionPackage))
    {
        if ((earlierPrimaryMissions?[missionPath] ?? earlierPrimaryMissions?[ContentPaths.BeforePlugin(missionPath)])?["tags"] is JsonArray earlierTags)
        {
            primaryMissions[missionPath] = new SortedDictionary<string, object>(StringComparer.Ordinal) { ["tags"] = earlierTags.Select(tag => tag!.GetValue<string>()).ToList() };
            missionsFromEarlier.Add(missionPath);
        }
        continue;
    }
    var info = missionPackage.GetExports().FirstOrDefault(e => e.ExportType == "FortMissionInfo");
    if (info is null) continue;
    var infoProps = JsonNode.Parse(JsonConvert.SerializeObject(info))!["Properties"] ?? new JsonObject();
    primaryMissions[missionPath] = new SortedDictionary<string, object>(StringComparer.Ordinal) { ["tags"] = Strings(infoProps["MissionTags"]) };
}

// The world map: theaters sit on sockets of the globe mesh and spawn a pin class there.
var mapPins = provider.Files.Values
    .Where(f => f.Extension == "uasset" && ContentPaths.IsContent(f.Path, "Environments/WorldMap/Blueprints/WM_Pin"))
    .Select(f => provider.TryLoadPackage(f, out var package)
        ? package.GetExports().Where(e => e.ExportType == "BlueprintGeneratedClass").Select(e => ContentPaths.ToGame(f.PathWithoutExtension) + "." + e.Name).FirstOrDefault()
        : null)
    .OfType<string>().OrderBy(path => path, StringComparer.Ordinal).ToList();
var globeSockets = new List<string>();
if (provider.TryLoadPackage("FortniteGame/Content/Environments/WorldMap/Meshes/WM_Globe.uasset", out var globe))
{
    globeSockets = globe.GetExports().Where(e => e.ExportType == "StaticMeshSocket")
        .Select(e => JsonNode.Parse(JsonConvert.SerializeObject(e))!["Properties"]?["SocketName"]?.GetValue<string>())
        .OfType<string>().OrderBy(name => name, StringComparer.Ordinal).ToList();
}

var difficulties = new SortedDictionary<string, object>(StringComparer.Ordinal);
foreach (var (id, row) in LoadRows(provider, JsonValue.Create("/Game/Balance/DataTables/GameDifficultyGrowthBounds.GameDifficultyGrowthBounds")))
{
    difficulties[id] = new SortedDictionary<string, object>(StringComparer.Ordinal)
    {
        ["difficulty"] = row!["Difficulty"]?.GetValue<double>() ?? 0,
        ["recommendedRating"] = row["RecommendedRating"]?.GetValue<int>() ?? 0,
        ["lootTierGroup"] = row["LootTierGroup"]?.GetValue<string>() ?? "",
        ["threat"] = row["ThreatDisplayName"]?["SourceString"]?.GetValue<string>() ?? ""
    };
}

// Mission alerts (DefaultGameData MissionAlerts and DailyMissionAlertQuota): which tile difficulties an alert can sit
// on, the loot tier group its rewards come from, its category (a MissionAlertCategories row: the map's storm swirl is
// for Storm and StormLow), the event flag it waits for, whether it only spreads storms, and its modifiers' tier group.
// The client counts the quota as the claim times over 24 hours old.
// 4.1 (CL-4053532) cooks DefaultGameData's MissionAlerts and MissionAlertSpreadDatas out of the client's paks (the
// properties are gone, as 3.6's mission infos): the earlier build's world.json (the fifth argument) gives them, whole.
var earlierWorld = args.Length > 4 && File.Exists(Path.Combine(args[4], "world.json")) ? JsonNode.Parse(File.ReadAllText(Path.Combine(args[4], "world.json"))) : null;
var missionAlertsFromEarlier = gameData["Properties"]?["MissionAlerts"] is null;
if (missionAlertsFromEarlier && earlierWorld?["missionAlerts"] is null)
    throw new InvalidOperationException("DefaultGameData names no MissionAlerts: give an earlier build's extraction folder as the fifth argument");
var missionAlerts = missionAlertsFromEarlier ? earlierWorld!["missionAlerts"]!.AsArray().Select(alert => JsonSerializer.Deserialize<SortedDictionary<string, object>>(alert!.ToJsonString())!).ToList()
    : LoadRows(provider, gameData["Properties"]!["MissionAlerts"]).Select(entry => new SortedDictionary<string, object>(StringComparer.Ordinal)
{
    ["name"] = entry.Key,
    ["category"] = entry.Value!["CategoryRowName"]?.GetValue<string>() ?? "",
    ["requiredEventFlag"] = entry.Value["RequiredEventFlag"]?.GetValue<string>() ?? "",
    ["onlyUsedForSpreading"] = entry.Value["bOnlyUsedForSpreading"]?.GetValue<bool>() ?? false,
    ["modifierTierGroup"] = entry.Value["ModifierTierGroup"]?.GetValue<string>() ?? "",
    ["minimumDifficulty"] = entry.Value["MinimumTileDifficulty"]?.GetValue<int>() ?? 0,
    ["maximumDifficulty"] = entry.Value["MaximumTileDifficulty"]?.GetValue<int>() ?? 0,
    ["zoneThemes"] = (entry.Value["AllowedZoneThemes"]?.AsArray() ?? []).Select(AssetPath).ToList(),
    ["missionGenerator"] = entry.Value["MissionGenerator"] is { } generator ? AssetPath(generator) : "",
    ["lootTierGroup"] = entry.Value["LootTierGroup"]?.GetValue<string>() ?? "",
    ["lootTier"] = entry.Value["LootTier"]?.GetValue<int>() ?? 0,
    ["spreadRowName"] = entry.Value["SpreadRowName"]?.GetValue<string>() is { } spread && spread != "None" ? spread : ""
}).ToList();
var dailyMissionAlertQuota = gameData["Properties"]?["DailyMissionAlertQuota"]?.GetValue<int>() ?? 0;
// From 1.7.2, MissionAlertCategories rows (FortMissionAlertCategoryData): the EFortMissionAlertCategory each category
// is, its daily quota (the profile's mission_alert_redemption_record keeps one claim slot per quota for each category)
// and whether an alert of it can be done again. MissionAlertSpreadDatas: how a storm alert spreads to nearby tiles.
// 2.2 (CL 3841827) drops the enum: its rows name themselves (CategoryRowName, an FName) and the record's claims are keyed
// by that name (FFortMissionAlertRecord ClaimDataMap, TMap<FString, FFortMissionAlertClaimData>), so `category` is the
// row's CategoryRowName there: what the record is keyed by, either way.
var missionAlertCategories = new SortedDictionary<string, object>(StringComparer.Ordinal);
if (gameData["Properties"]?["MissionAlertCategories"] is { } categoryTable)
{
    foreach (var (name, row) in LoadRows(provider, categoryTable))
    {
        missionAlertCategories[name] = new SortedDictionary<string, object>(StringComparer.Ordinal)
        {
            ["category"] = row!["Category"]?.GetValue<string>() is { } category ? category.Split("::").Last()
                : row["CategoryRowName"]?.GetValue<string>() is { } rowName && rowName != "None" ? rowName : "",
            ["quota"] = row["Quota"]?.GetValue<int>() ?? 0,
            ["repeatable"] = row["MissionAlertRepeatable"]?.GetValue<bool>() ?? false
        };
    }
}
var missionAlertSpreads = new SortedDictionary<string, object>(StringComparer.Ordinal);
if (gameData["Properties"]?["MissionAlertSpreadDatas"] is null && earlierWorld?["missionAlertSpreads"] is JsonObject earlierSpreads)
{
    foreach (var (name, spread) in earlierSpreads) missionAlertSpreads[name] = JsonSerializer.Deserialize<SortedDictionary<string, object>>(spread!.ToJsonString())!;
}
else if (gameData["Properties"]?["MissionAlertSpreadDatas"] is { } spreadTable)
{
    foreach (var (name, row) in LoadRows(provider, spreadTable))
    {
        missionAlertSpreads[name] = new SortedDictionary<string, object>(StringComparer.Ordinal)
        {
            ["chanceToSpread"] = row!["ChanceToSpread"]?.GetValue<double>() ?? 0,
            ["totalChancesToSpread"] = row["TotalChancesToSpread"]?.GetValue<int>() ?? 0,
            ["maxNumTilesToSpreadTo"] = row["MaxNumTilesToSpreadTo"]?.GetValue<int>() ?? 0,
            ["spreadInterval"] = row["SpreadInterval"]?.GetValue<double>() ?? 0,
            ["missionAlertRowName"] = row["MissionAlertRowName"]?.GetValue<string>() ?? ""
        };
    }
}

// Item upgrades: XP per level by curve row (index = level), XP back for recycling at a level, and the MetaRecipes
// (Evolve.* and Recycle.*: costs, results and the gameplay tags that unlock them).
// UFortItemDefinition::MaxStackSize: an int32 to 12.00, an FScalableFloat {Value, Curve} from 12.10 (CL-11883027; the 12.10 SDK,
// +0x168 size 0x20). An item whose Curve names a row is listed: its stack would follow the row, and the backend keeps Value.
static int? MaxStackSize(JsonNode? node, string templateId)
{
    if (node is JsonValue value) return value.GetValue<int>();
    if (node is not JsonObject scalable) return null;
    if (scalable["Curve"]?["RowName"]?.GetValue<string>() is { } row and not "None") StackSizes.Curved.Add($"{templateId} ({row})");
    return scalable["Value"] is JsonValue scalar ? (int)Math.Round(scalar.GetValue<double>()) : null;
}

// A curve table's rows, one value a level. From 12.21 a row holds only the keys a straight line between them can't give
// (XPAccountItemLevels: levels 1 and 50), and the game evaluates the levels between (FSimpleCurve::Eval, RCIM_Linear).
static SortedDictionary<string, List<double>> Curves(DefaultFileProvider provider, string path)
{
    var curves = new SortedDictionary<string, List<double>>(StringComparer.Ordinal);
    if (!provider.TryLoadPackage(path, out var package)) throw new InvalidOperationException($"{path} not found");
    var rows = JsonNode.Parse(JsonConvert.SerializeObject(package.GetExports().First(e => e.ExportType == "CurveTable")))!["Rows"]!.AsObject();
    foreach (var (name, row) in rows)
    {
        var keys = row!["Keys"]!.AsArray().Select(k => (time: (int)k!["Time"]!.GetValue<double>(), value: k["Value"]!.GetValue<double>())).ToList();
        var values = new List<double> { 0 };
        for (var level = 1; level <= keys[^1].time; level++)
        {
            var next = keys.FindIndex(k => k.time >= level);
            var (to, from) = (keys[next], keys[Math.Max(next - 1, 0)]);
            values.Add(to.time == level || next == 0 ? to.value : from.value + (to.value - from.value) * (level - from.time) / (to.time - from.time));
        }
        curves[name] = values;
    }
    return curves;
}
var recipes = new SortedDictionary<string, object>(StringComparer.Ordinal);
foreach (var (id, row) in LoadRows(provider, JsonValue.Create("/Game/Items/Datatables/MetaRecipes.MetaRecipes")))
{
    recipes[id] = new SortedDictionary<string, object>(StringComparer.Ordinal)
    {
        ["costs"] = Items(row!["RecipeCosts"], assetTypes),
        ["results"] = Items(row["RecipeResults"], assetTypes),
        ["catalysts"] = Strings(row["RequiredCatalysts"])
    };
}
// The DisassembleRecipes rows world items name (what recycling one in the backpack gives back, at full value).
var disassembleRecipes = new SortedDictionary<string, object>(StringComparer.Ordinal);
if (provider.TryLoadPackage("FortniteGame/Content/Items/Datatables/DisassembleRecipes.uasset", out _))
{
    var named = items.Values.OfType<SortedDictionary<string, object>>()
        .Select(item => item.GetValueOrDefault("disassembleRecipe") as string).OfType<string>().ToHashSet(StringComparer.Ordinal);
    foreach (var (id, row) in LoadRows(provider, JsonValue.Create("/Game/Items/Datatables/DisassembleRecipes.DisassembleRecipes")))
        if (named.Contains(id)) disassembleRecipes[id] = Items(row!["RecipeResults"], assetTypes);
}
var upgrades = new SortedDictionary<string, object>(StringComparer.Ordinal)
{
    ["levelCosts"] = Curves(provider, "FortniteGame/Content/Balance/DataTables/XPAccountItemLevels.uasset"),
    ["recycleXp"] = Curves(provider, "FortniteGame/Content/Balance/DataTables/XPAccountItemRewards.uasset"),
    ["ratings"] = Curves(provider, "FortniteGame/Content/Items/Datatables/BaseItemRating.uasset"),
    ["recipes"] = recipes
};
if (disassembleRecipes.Count > 0) upgrades["disassembleRecipes"] = disassembleRecipes;
if (craftingRecipes.Count > 0) upgrades["craftingRecipes"] = craftingRecipes;

// The expedition board: each slot (unlocked by its tag on the skill tree) and its generator, and the recipes.
var expeditionRecipes = new SortedDictionary<string, object>(StringComparer.Ordinal);
foreach (var (id, row) in LoadRows(provider, JsonValue.Create("/Game/Expeditions/ExpeditionRecipes.ExpeditionRecipes")))
{
    expeditionRecipes[id] = new SortedDictionary<string, object>(StringComparer.Ordinal)
    {
        ["costs"] = Items(row!["RecipeCosts"], assetTypes),
        ["results"] = Items(row["RecipeResults"], assetTypes),
        ["catalysts"] = Strings(row["RequiredCatalysts"])
    };
}
var expeditionSlots = new SortedDictionary<string, object>(StringComparer.Ordinal);
foreach (var (id, row) in LoadRows(provider, manager["ExpeditionSlotsDataTable"]))
{
    expeditionSlots[id] = new SortedDictionary<string, object>(StringComparer.Ordinal)
    {
        ["tag"] = row!["SlotTag"]?["TagName"]?.GetValue<string>() ?? "",
        ["generator"] = row["LootTierGroup"]?.GetValue<string>() ?? ""
    };
}
// Bonus criteria (DefaultGameData ExpeditionCriteriaRequirementsData, FortCriteriaRequirementData): the hero tag a squad
// member needs (and the minimum rarity when bRequireRarity), and the rating multiplier it gives (on that member, or on
// the whole squad when bGlobalMod).
var expeditionCriteria = new SortedDictionary<string, object>(StringComparer.Ordinal);
foreach (var (id, row) in LoadRows(provider, gameData["Properties"]!["ExpeditionCriteriaRequirementsData"]))
{
    expeditionCriteria[id] = new SortedDictionary<string, object>(StringComparer.Ordinal)
    {
        ["tag"] = row!["RequiredTag"]?["TagName"]?.GetValue<string>() ?? "None",
        ["global"] = row["bGlobalMod"]?.GetValue<bool>() ?? false,
        ["mod"] = row["ModValue"]?.GetValue<double>() ?? 0,
        ["rarity"] = row["bRequireRarity"]?.GetValue<bool>() == true ? Enum(row["RequiredRarity"]) ?? "Handmade" : ""
    };
}

// The collection book (CollectionBook/Data/CollectionBookData): pages and their profile, sections, slots and the
// items each takes, the slot XP weights (FortCollectionBookSlotData: Constant + level x ItemLevel + rarity factor x
// Rarity + rating x ItemRating), the rarity factor curve (by rarity, Handmade = 0) and the book levels' rewards.
static object BookRewards(JsonNode? rewards, AssetTypes assetTypes) => new SortedDictionary<string, object>(StringComparer.Ordinal)
{
    ["standard"] = Items(rewards?["StandardRewards"], assetTypes),
    ["hidden"] = Items(rewards?["HiddenRewards"], assetTypes),
    ["selectable"] = (rewards?["SelectableRewards"]?.AsArray() ?? []).Select(group => Items(group?["Rewards"], assetTypes)).ToList()
};
var book = LoadExport(provider, JsonValue.Create("/Game/CollectionBook/Data/CollectionBookData.CollectionBookData"), "FortCollectionBookData")["Properties"]!;
var bookPages = new SortedDictionary<string, object>(StringComparer.Ordinal);
foreach (var (id, row) in LoadRows(provider, book["PageData"]))
    bookPages[id] = new SortedDictionary<string, object>(StringComparer.Ordinal)
    {
        ["profile"] = (row!["ProfileId"]?.GetValue<string>() ?? "").ToLowerInvariant(),
        ["sections"] = Strings(row["SectionRowNames"]),
        ["rewards"] = BookRewards(row["Rewards"], assetTypes)
    };
var bookSections = new SortedDictionary<string, object>(StringComparer.Ordinal);
foreach (var (id, row) in LoadRows(provider, book["SectionData"]))
    bookSections[id] = new SortedDictionary<string, object>(StringComparer.Ordinal)
    {
        ["slots"] = Strings(row!["SlotRowNames"]),
        ["rewards"] = BookRewards(row["Rewards"], assetTypes)
    };
// From 4.5 (CL 4159770) a slot's PurchaseCosts (FDataTableRowHandle into CollectionBookRecipes) is what researching or
// recruiting its item from the book costs (FFortCollectionBookDirectPurchaseData {PurchaseCosts, PurchaseCatalysts}):
// the slot carries the row's name as `purchase` and `recipes` holds the rows. The book's UnslotCost (20 V-Bucks) is
// `unslotCost`. Builds before 4.5 have neither, so their files are as they were.
var bookSlots = new SortedDictionary<string, object>(StringComparer.Ordinal);
var bookRecipes = new SortedDictionary<string, object>(StringComparer.Ordinal);
var recipeTables = new Dictionary<string, JsonObject>(StringComparer.Ordinal);
foreach (var (id, row) in LoadRows(provider, book["SlotData"]))
{
    var slot = new SortedDictionary<string, object>(StringComparer.Ordinal)
    {
        ["weight"] = row!["SlotXpWeightName"]?.GetValue<string>() ?? "Default",
        ["items"] = (row["AllowedItems"]?.AsArray() ?? []).Select(path => assetTypes.TemplateId(AssetPath(path))).Where(t => t is not null and not "None").ToList(),
        ["personalities"] = (row["AllowedWorkerPersonalities"]?.AsArray() ?? []).Select(tag => tag?["TagName"]?.GetValue<string>())
            .Where(tag => !string.IsNullOrEmpty(tag) && tag != "None").Distinct().ToList()
    };
    if (row["PurchaseCosts"] is JsonObject handle && handle["DataTable"] is JsonObject table
        && handle["RowName"]?.GetValue<string>() is { Length: > 0 } recipe && recipe != "None")
    {
        var file = PackageFile(table);
        if (!recipeTables.TryGetValue(file, out var rows)) recipeTables[file] = rows = LoadRows(provider, table);
        if (rows[recipe] is JsonObject recipeRow)
        {
            slot["purchase"] = recipe;
            bookRecipes[recipe] = new SortedDictionary<string, object>(StringComparer.Ordinal)
            {
                ["costs"] = Items(recipeRow["PurchaseCosts"], assetTypes),
                ["catalysts"] = Strings(recipeRow["PurchaseCatalysts"])
            };
        }
    }
    bookSlots[id] = slot;
}
var unslotCost = Items(book["UnslotCost"], assetTypes);
var bookWeights = new SortedDictionary<string, object>(StringComparer.Ordinal);
foreach (var (id, row) in LoadRows(provider, book["XPWeightData"]))
    bookWeights[id] = new SortedDictionary<string, object>(StringComparer.Ordinal)
    {
        ["constant"] = row!["ConstantWeight"]?.GetValue<double>() ?? 0,
        ["rarity"] = row["RarityWeight"]?.GetValue<double>() ?? 0,
        ["level"] = row["ItemLevelWeight"]?.GetValue<double>() ?? 0,
        ["rating"] = row["ItemRatingWeight"]?.GetValue<double>() ?? 0
    };
var rarityCurve = LoadExport(provider, book["SlotRarityFactorData"], "CurveFloat")["Properties"]!["FloatCurve"]!["Keys"]!.AsArray()
    .Select(k => (time: k!["Time"]!.GetValue<double>(), value: k["Value"]!.GetValue<double>())).ToList();
var rarityFactor = Enumerable.Range(0, 7).Select(r => rarityCurve.FirstOrDefault(k => k.time == r).value).ToList();
var bookLevels = new List<object>();
foreach (var (id, row) in LoadRows(provider, book["BookXPData"]).OrderBy(entry => int.Parse(entry.Key)))
    bookLevels.Add(new SortedDictionary<string, object>(StringComparer.Ordinal)
    {
        ["level"] = int.Parse(id),
        ["totalXp"] = row!["TotalXpToGetToThisLevel"]?.GetValue<int>() ?? 0,
        ["rewards"] = BookRewards(row["Rewards"], assetTypes)
    });

// Account levels (FortLevelUpData): the total XP each level needs, how XP shows in the UI, and what reaching it gives
// ("/Game/Items/Tokens/HomebasePoints.HomebasePoints=1", comma separated).
// 6.30 (CL 4573096) moves them to Balance/DataTables/AccountLevels (DefaultGameData XPAccountLevelsTable), FortLevelUpDataV2
// rows whose Rewards are {TemplateId, Quantity} (Update v6.30: "You will now receive FORT stats, Upgrade Points, Research
// Point Generation, Heroes, Schematics, or other items and resources every time your Account Level increases"), written
// as {templateId, quantity}; a row with an empty TemplateId gives nothing.
var accountLevels = new List<object>();
foreach (var (id, row) in LoadRows(provider, gameData["Properties"]!["XPAccountLevelsTable"] ?? JsonValue.Create("/Game/Balance/DataTables/XPAccountLevels.XPAccountLevels"))
    .OrderBy(entry => int.Parse(entry.Key)))
{
    var rewards = row!["Rewards"] is JsonArray rewardsV2
        ? rewardsV2.Select(reward => (templateId: reward!["TemplateId"]?.GetValue<string>() ?? "", quantity: reward["Quantity"]?.GetValue<int>() ?? 1))
            .Where(reward => reward.templateId != "")
            .Select(reward => new SortedDictionary<string, object>(StringComparer.Ordinal) { ["templateId"] = reward.templateId, ["quantity"] = reward.quantity })
            .ToList()
        : (row["ItemRewardsText"]?.GetValue<string>() ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
        .Select(reward => reward.Split('='))
        .Select(parts => new SortedDictionary<string, object>(StringComparer.Ordinal)
        {
            ["asset"] = parts[0].Split('.').Last(),
            ["quantity"] = parts.Length > 1 && int.TryParse(parts[1], out var quantity) ? quantity : 1
        })
        .ToList();
    accountLevels.Add(new SortedDictionary<string, object>(StringComparer.Ordinal)
    {
        ["level"] = int.Parse(id),
        ["xp"] = row["XP"]?.GetValue<long>() ?? 0,
        ["displayMultiplier"] = row["XPDisplayMultiplier"]?.GetValue<double>() ?? 1,
        ["restXpCap"] = row["RestXPCap"]?.GetValue<int>() ?? 0,
        ["restXpRechargeRate"] = row["RestXPRechargeRate"]?.GetValue<int>() ?? 0,
        ["boostXpPerConsumable"] = row["BoostXPPerConsumable"]?.GetValue<int>() ?? 0,
        ["rewards"] = rewards
    });
}

// 4.2's (CL 4072250) Perk Recombobulator tables, which DefaultGameData names from 4.2 (UFortGameData +0xF58 to +0x1020;
// earlier builds name none and get an empty file):
// - slotLoadouts (AlterationSlotsLoadouts, FAlterationSlotsLoadout): each loadout's slots in order, an item's
//   alterations[i] being slot i's perk: the level and rarity that unlock it, its slot definition, whether it can be
//   respecced, and the rarities a new item's perk there starts between (SlotInitMin, SlotInitMax; the SlotRarityInitRow
//   weights are cooked out of the client).
// - slotDefinitions (AlterationSlotDefinitions): the group a slot draws its perks from (InitTierGroup) and what replacing
//   its perk costs (BaseRespecCosts).
// - groups (AlterationGroups, RarityMapping): by rarity, the perks a slot of the group can hold, their initial roll
//   weights and the exclusion names a weapon's named exclusions rule them out by.
// - namedExclusions (AlterationNamedExclusions), migration (AlterationMigrationMapping: a legacy perk's new perk and, for
//   some, a second one) and intrinsic (AlterationIntrinsicMapping: the element perk a weapon's damage tag gives it).
var alterationTables = new SortedDictionary<string, object>(StringComparer.Ordinal);
JsonObject? GameDataTable(string name) =>
    gameData["Properties"]?[name] is { } reference && AssetPath(reference) is { Length: > 0 } and not "None" ? LoadRows(provider, reference) : null;
if (GameDataTable("AlterationSlotsLoadouts") is { } loadoutRows)
{
    alterationTables["slotLoadouts"] = new SortedDictionary<string, object>(loadoutRows.ToDictionary(row => row.Key, row => (object)
        (row.Value!["AlterationSlots"]?.AsArray() ?? []).Select(slot => new SortedDictionary<string, object>(StringComparer.Ordinal)
        {
            ["unlockLevel"] = slot!["UnlockLevel"]?.GetValue<int>() ?? 0,
            ["unlockRarity"] = Enum(slot["UnlockRarity"]) ?? "Handmade",
            ["slotDefinition"] = slot["SlotDefinitionRow"]?.GetValue<string>() ?? "None",
            ["respeccable"] = slot["bRespeccable"]?.GetValue<bool>() ?? false,
            ["initMin"] = Enum(slot["SlotInitMin"]) ?? "Handmade",
            ["initMax"] = Enum(slot["SlotInitMax"]) ?? "Handmade"
        }).ToList()), StringComparer.Ordinal);
    alterationTables["slotDefinitions"] = new SortedDictionary<string, object>(GameDataTable("AlterationSlotDefinitions")!.ToDictionary(row => row.Key, row => (object)
        new SortedDictionary<string, object>(StringComparer.Ordinal)
        {
            ["group"] = row.Value!["InitTierGroup"]?.GetValue<string>() ?? "None",
            ["respecCosts"] = Items(row.Value["BaseRespecCosts"], assetTypes)
        }), StringComparer.Ordinal);
    alterationTables["groups"] = new SortedDictionary<string, object>(GameDataTable("AlterationGroups")!.ToDictionary(row => row.Key, row => (object)
        new SortedDictionary<string, object>((row.Value!["RarityMapping"]?.AsArray() ?? []).ToDictionary(
            pair => Enum(pair!["Key"])!, pair => (object)(pair!["Value"]?["WeightData"]?.AsArray() ?? []).Select(weight => new SortedDictionary<string, object>(StringComparer.Ordinal)
            {
                ["alteration"] = weight!["AID"]?.GetValue<string>() ?? "",
                ["weight"] = weight["InitialRollWeight"]?.GetValue<int>() ?? 0,
                ["exclusions"] = Strings(weight["ExclusionNames"])
            }).ToList()), StringComparer.Ordinal)), StringComparer.Ordinal);
    alterationTables["namedExclusions"] = new SortedDictionary<string, object>(GameDataTable("AlterationNamedExclusions")!.ToDictionary(
        row => row.Key, row => (object)Strings(row.Value!["ExclusionNames"])), StringComparer.Ordinal);
    alterationTables["migration"] = new SortedDictionary<string, object>(GameDataTable("AlterationMigrationMapping")!.ToDictionary(
        row => row.Key, row => (object)new SortedDictionary<string, object>(StringComparer.Ordinal)
        {
            ["alteration"] = row.Value!["NewAlteration"]?.GetValue<string>() ?? "",
            ["additional"] = row.Value["AdditionalAlteration"]?.GetValue<string>() ?? ""
        }), StringComparer.Ordinal);
    alterationTables["intrinsic"] = new SortedDictionary<string, object>(GameDataTable("AlterationIntrinsicMapping")!.ToDictionary(
        row => row.Key, row => (object)(row.Value!["NewAlteration"]?.GetValue<string>() ?? "")), StringComparer.Ordinal);
}

// The Creative islands that are in the build but not in its Island Select (src/gamedata/creativeplots.js): the plots its
// Creative_CreateIsland_UI doesn't name whose playset brings something, a level that is in the paks (PlaysetToSpawn) or
// actors of its own record (ActorClassCount). Not the featured rifts' (bNeverPersisted). {} on a build without that list.
// From 16.10 (CL-15913292) the list is a table beside it, DT_IslandTemplateDefinitions, by primary asset name. Its paks still have 16.00's
// Thermometer 2.0 island, a player's type that is listed no more (Creative.Beta.EarlyAccess): left out.
var creativePlots = new SortedDictionary<string, object>(StringComparer.Ordinal);
if (provider.TryLoadPackage("FortniteGame/Content/Playgrounds/Items/Portals/UI/Creative_CreateIsland_UI.uasset", out var islandSelect))
{
    var listed = JsonConvert.SerializeObject(islandSelect.GetExports());
    const string islandTable = "/Game/Playgrounds/Items/Portals/UI/DT_IslandTemplateDefinitions";
    if (provider.Files.ContainsKey(ContentPaths.ToFile(islandTable) + ".uasset"))
        listed += string.Concat(LoadRows(provider, new JsonObject { ["AssetPathName"] = islandTable + ".DT_IslandTemplateDefinitions" })
            .Where(row => row.Value?["bIncluded"]?.GetValue<bool>() == true).Select(row => $"/Plots/{row.Value!["RealEstatePlotItemId"]?["PrimaryAssetName"]}."));
    foreach (var file in provider.Files.Values.Where(f => f.Extension == "uasset" && f.Path.StartsWith("FortniteGame/Content/Playgrounds/Items/Plots/", StringComparison.OrdinalIgnoreCase)))
    {
        if (listed.Contains($"/Plots/{file.NameWithoutExtension}.", StringComparison.OrdinalIgnoreCase) || !provider.TryLoadPackage(file.Path, out var package)) continue;
        foreach (var export in package.GetExports().Where(e => e.ExportType == "FortCreativeRealEstatePlotItemDefinition"))
        {
            var plot = JsonNode.Parse(JsonConvert.SerializeObject(export))!["Properties"];
            if (plot?["BasePlayset"] is not JsonObject basePlayset || plot["bNeverPersisted"]?.GetValue<bool>() == true
                || plot["GameplayTags"]?.ToJsonString().Contains("Creative.Beta.EarlyAccess", StringComparison.Ordinal) == true
                || !provider.TryLoadPackage(PackageFile(basePlayset), out var playsetPackage)) continue;
            var playset = playsetPackage.GetExports().Where(e => e.ExportType == "FortPlaysetItemDefinition").Select(e => JsonNode.Parse(JsonConvert.SerializeObject(e))!["Properties"]).FirstOrDefault();
            var level = playset?["PlaysetToSpawn"]?["AssetPathName"]?.GetValue<string>() is { Length: > 0 } path and not "None" ? ContentPaths.ToFile(path.Split('.')[0]) + ".umap" : null;
            if (level is not null ? !provider.Files.ContainsKey(level) : playset?["ActorClassCount"] is not JsonArray { Count: > 0 }) continue;
            creativePlots[$"CreativePlot:{export.Name.ToLowerInvariant()}"] = new SortedDictionary<string, object>(StringComparer.Ordinal)
            {
                ["name"] = (plot["UIDisplayName"]?["SourceString"]?.GetValue<string>() ?? export.Name).Replace("{islandIndex}", "").Trim()
            };
        }
    }
}

// What the Creative inventory has no row for (src/events/creativeinventory.js), {} on a build without CreativeItemDefList:
// - playset items whose playset places actors, every one of whose classes is in the paks;
// - device traps with a name, an icon and a class in the paks, that aren't one side of a context trap or placed by a listed
//   playset. Left out by name: the Bouncer's ceiling piece, which its context trap doesn't use, the first Prop-O-Matic Manager and spikes, which listed items replaced, and the dots and rings the
//   Waypoint Dispenser drops.
var creativeItems = new SortedDictionary<string, object>(StringComparer.Ordinal);
var ownItems = new SortedDictionary<string, object>(StringComparer.Ordinal);
if (provider.Files.ContainsKey("FortniteGame/Content/Playgrounds/VendingMachineData/CreativeItemDefList.uasset"))
{
    var itemList = new JsonObject { ["AssetPathName"] = "/Game/Playgrounds/VendingMachineData/CreativeItemDefList.CreativeItemDefList" };
    var itemRows = LoadRows(provider, itemList).ToList();
    var listedItems = itemRows.Select(row => row.Value?["ItemPrimaryAssetId"]?["PrimaryAssetName"]?.ToString() ?? "")
        .ToHashSet(StringComparer.OrdinalIgnoreCase);
    // 16.30 (CL-16163563) on: the rows name the playsets themselves (Playset:PID_), and the items that placed them are gone.
    var listsPlaysets = itemRows.Any(row => row.Value?["ItemPrimaryAssetId"]?["PrimaryAssetType"]?["Name"]?.ToString() == "Playset");
    // The first export of these types' properties, or null for a package that can't be read.
    JsonNode? Definition(string path, Func<string, bool> type) => provider.TryLoadPackage(path, out var package)
        ? package.GetExports().Where(e => type(e.ExportType)).Select(e => JsonNode.Parse(JsonConvert.SerializeObject(e))!["Properties"]).FirstOrDefault() : null;
    static string? ClassPath(JsonNode? node) => (node is JsonObject ? node["AssetPathName"] : node)?.ToString() is { Length: > 0 } path && path[0] == '/' ? path.Split('.')[0] : null;
    bool InPaks(string path) => path.StartsWith("/Script/", StringComparison.Ordinal) || provider.Files.ContainsKey(ContentPaths.ToFile(path) + ".uasset");
    var definitions = provider.Files.Values.Where(f => f.Extension == "uasset").ToList();
    var consumables = new SortedDictionary<string, List<string>>(StringComparer.Ordinal);
    // The item that places each playset, for creativeassets.json: the scanned ones only.
    var playsets = new SortedDictionary<string, string>(StringComparer.OrdinalIgnoreCase);
    var placedClasses = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
    foreach (var file in definitions.Where(f => f.NameWithoutExtension.Contains("_PlaysetGrenade_Instance_", StringComparison.OrdinalIgnoreCase)))
    {
        if (Definition(file.Path, type => type == "FortPlaysetGrenadeItemDefinition") is not { } item) continue;
        var playsetPath = System.Text.RegularExpressions.Regex.Match(item.ToJsonString(), "\"(/[^\"]*/PID_[^\".]*)").Groups[1].Value;
        if (playsetPath.Length > 0 && assetTypes.Scans("Consumable", file.Path)) playsets[playsetPath.Split('/').Last()] = file.NameWithoutExtension;
        if (playsetPath.Length == 0 || Definition(ContentPaths.ToFile(playsetPath) + ".uasset", type => type == "FortPlaysetItemDefinition")?["ActorClassCount"] is not JsonArray { Count: > 0 } counts) continue;
        var classes = counts.Select(count => ClassPath(count?["Key"])).OfType<string>().ToList();
        var name = file.NameWithoutExtension;
        if (listedItems.Contains(name)) { placedClasses.UnionWith(classes); continue; }
        if (!classes.All(InPaks)) continue;
        var category = name.Contains("_Devices_", StringComparison.OrdinalIgnoreCase) ? "Devices"
            : new[] { "Gallery", "_Props_", "ShootingTargets" }.Any(part => name.Contains(part, StringComparison.OrdinalIgnoreCase)) || name.EndsWith("_G", StringComparison.OrdinalIgnoreCase) ? "Gallery" : "Prefabs";
        if (!consumables.TryGetValue(category, out var names)) consumables[category] = names = [];
        names.Add(name);
    }
    // The playsets the game finds, of Creative's own plugins too (below).
    var playsetItems = new SortedSet<string>(StringComparer.OrdinalIgnoreCase);
    var playsetPrefabs = new SortedDictionary<string, List<string>>(StringComparer.Ordinal);
    foreach (var file in definitions.Where(f => listsPlaysets && f.NameWithoutExtension.StartsWith("PID_", StringComparison.OrdinalIgnoreCase)
        && f.Path.StartsWith("FortniteGame/Content/Playsets/", StringComparison.OrdinalIgnoreCase)).OrderBy(f => f.Path, StringComparer.Ordinal))
    {
        if (Definition(file.Path, type => type == "FortPlaysetItemDefinition") is not { } playset) continue;
        var name = file.NameWithoutExtension;
        // The islands' own ground (creative.js) is no item.
        if (name.StartsWith("PID_Playset_", StringComparison.OrdinalIgnoreCase)) continue;
        if (assetTypes.Scans("Playset", file.Path)) playsetItems.Add(name);
        if (playset["ActorClassCount"] is not JsonArray { Count: > 0 } counts) continue;
        var classes = counts.Select(count => ClassPath(count?["Key"])).OfType<string>().ToList();
        if (listedItems.Contains(name)) { placedClasses.UnionWith(classes); continue; }
        if (!classes.All(InPaks) || !assetTypes.Scans("Playset", file.Path)) continue;
        var category = name.Contains("_Device", StringComparison.OrdinalIgnoreCase) ? "Devices"
            : new[] { "Gallery", "_Props_", "ShootingTargets" }.Any(part => name.Contains(part, StringComparison.OrdinalIgnoreCase)) || name.EndsWith("_G", StringComparison.OrdinalIgnoreCase) ? "Gallery" : "Prefabs";
        if (!playsetPrefabs.TryGetValue(category, out var names)) playsetPrefabs[category] = names = [];
        names.Add(name);
    }
    if (consumables.Count > 0) creativeItems["Consumable"] = consumables;
    if (playsetPrefabs.Count > 0) creativeItems["Playset"] = playsetPrefabs;
    var replacedTraps = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { "TID_Ceiling_BouncePad_Athena_R_T01", "TID_Creative_PropPossessorConfig", "TID_Floor_Spikes_Athena_R_T03", "TID_Floor_WaypointDot", "TID_Floor_WaypointRing" };
    var traps = definitions.Where(f => f.NameWithoutExtension.StartsWith("TID_", StringComparison.OrdinalIgnoreCase)
            && (f.Path.StartsWith("FortniteGame/Content/Athena/Items/Traps/", StringComparison.OrdinalIgnoreCase) || f.Path.StartsWith("FortniteGame/Content/Creative/Devices/", StringComparison.OrdinalIgnoreCase)))
        .Select(f => (Name: f.NameWithoutExtension, Item: Definition(f.Path, type => type.EndsWith("TrapItemDefinition", StringComparison.Ordinal)))).Where(trap => trap.Item is not null).ToList();
    var sides = string.Join(' ', traps.SelectMany(trap => new[] { "FloorTrap", "WallTrap", "CeilingTrap" }.Select(side => trap.Item![side]?["ObjectName"]?.ToString() ?? "")));
    var devices = traps.Where(trap => !listedItems.Contains(trap.Name) && !replacedTraps.Contains(trap.Name) && !sides.Contains($"'{trap.Name}'", StringComparison.OrdinalIgnoreCase)
            && trap.Item!["DisplayName"]?["SourceString"] is not null && ClassPath(trap.Item["SmallPreviewImage"]) is not null
            && ClassPath(trap.Item["BlueprintClass"]) is { } blueprint && InPaks(blueprint) && !placedClasses.Contains(blueprint))
        .Select(trap => trap.Name).Order(StringComparer.Ordinal).ToList();
    if (devices.Count > 0) creativeItems["Trap"] = new SortedDictionary<string, List<string>>(StringComparer.Ordinal) { ["Devices"] = devices };

    // creativeassets.json, for src/events/creativeownitems.js: from the cooked asset registry's PrimaryAssetType and PrimaryAssetName.
    var primary = new Dictionary<string, HashSet<string>>(StringComparer.OrdinalIgnoreCase);
    var creativeAssets = new[] { "AthenaGadget", "Consumable" }.ToDictionary(type => type, _ => new SortedSet<string>(StringComparer.OrdinalIgnoreCase));
    // What the game finds by its id but items.json leaves out: a class ItemClasses.Parents lacks (FortPlaysetGrenadeItemDefinition,
    // FortWeaponMeleeDualWieldItemDefinition, FortContextTrapItemDefinition). And what lies outside the scanned folders, for Unknown.
    // Every other type of a FortWorldItemDefinition is there for its name alone: Deco, Gadget and Ingredient are in items.json, the
    // Creative quickbar's own are in no scanned folder.
    var leftOutItems = new[] { "Ammo", "Trap", "Weapon", "WorldItem", "Deco", "Gadget", "Ingredient", "MultiItem", "CreativePlayset", "CreativeUserPrefab" }.ToDictionary(type => type, _ => new SortedSet<string>(StringComparer.OrdinalIgnoreCase));
    var found = new HashSet<string>(items.Keys.Select(id => id.Split(':')[1]).Concat(playsets.Values), StringComparer.OrdinalIgnoreCase);
    var unscanned = new SortedSet<string>(StringComparer.Ordinal);
    // LeftOut: what the files have and the box refuses on purpose, vehicles and the items of the plugins left out below.
    var refused = new SortedSet<string>(StringComparer.Ordinal);
    var registry = new CUE4Parse.UE4.AssetRegistry.FAssetRegistryState(new CUE4Parse.UE4.Readers.FByteArchive("AssetRegistry", provider.SaveAsset("FortniteGame/AssetRegistry.bin"), provider.Versions));
    foreach (var asset in registry.PreallocatedAssetDataBuffers)
    {
        var tags = asset.TagsAndValues.ToDictionary(tag => tag.Key.Text, tag => tag.Value);
        if (!tags.TryGetValue("PrimaryAssetType", out var type) || !tags.TryGetValue("PrimaryAssetName", out var name)) continue;
        if (!primary.TryGetValue(name, out var types)) primary[name] = types = [];
        types.Add(type);
        if (type == "Vehicle") { refused.Add(name.ToLowerInvariant()); continue; }
        if (!creativeAssets.TryGetValue(type, out var names) && !leftOutItems.TryGetValue(type, out names)) continue;
        if (!asset.PackageName.Text.StartsWith("/Game/", StringComparison.OrdinalIgnoreCase)) continue;
        if (!assetTypes.Scans(type, ContentPaths.ToFile(asset.PackageName.Text) + ".uasset")) { unscanned.Add(name.ToLowerInvariant()); continue; }
        found.Add(name);
        if (!playsets.ContainsValue(name) && (creativeAssets.ContainsKey(type) || !items.ContainsKey($"{type}:{name.ToLowerInvariant()}"))) names.Add(name);
    }
    foreach (var names in leftOutItems.Values) names.ExceptWith(creativeAssets.Values.SelectMany(own => own));
    var unknownItems = items.Keys.Select(id => id.Split(':')).Where(id => id[0] is "Weapon" or "Trap" or "Ammo" or "WorldItem"
        && !creativeAssets["Consumable"].Contains(id[1]) && !(primary.TryGetValue(id[1], out var types) && types.Contains(id[0]))).Select(id => id[1]).ToList();
    // Plugins: by game feature plugin and type, what the folders its own GameFeatureData scans have (creativeweapons.js pluginItems).
    // Creative's own (CRD_, CRG_, CRP_) go to Playsets, each playset with the item that places it.
    // Left out: the Kingsman's (switched off by a hotfix), what no player holds, a mode's skin, Creative's own, Save the World.
    var leftOut = new System.Text.RegularExpressions.Regex("^(Game|Mantis|EventMode|Goose|Hoagie|Melt|Argon|Nitrogen|SaveTheWorld)$");
    // An item its plugin doesn't scan for under its own type goes to Unknown (Core-Backend #621): Bodyguard's (16.10) names its
    // Gameplay folder for WeaponRanged, and its two pistols are of the type Weapon.
    var pluginTypes = new[] { "Ammo", "AthenaGadget", "Consumable", "Trap", "Weapon", "WorldItem", "Deco", "Gadget", "Ingredient", "MultiItem" };
    foreach (var asset in registry.PreallocatedAssetDataBuffers.Where(asset => asset.PackageName.Text.Split('/').ElementAtOrDefault(1) is { } root && root != "Game" && leftOut.IsMatch(root)))
    {
        var tags = asset.TagsAndValues.ToDictionary(tag => tag.Key.Text, tag => tag.Value);
        if (tags.TryGetValue("PrimaryAssetType", out var type) && pluginTypes.Contains(type) && tags.TryGetValue("PrimaryAssetName", out var name) && !found.Contains(name)) refused.Add(name.ToLowerInvariant());
    }
    var pluginAssets = new SortedDictionary<string, object>(StringComparer.Ordinal);
    foreach (var plugin in registry.PreallocatedAssetDataBuffers.GroupBy(asset => asset.PackageName.Text.Split('/').ElementAtOrDefault(1) ?? "").Where(group => group.Key.Length > 0 && !leftOut.IsMatch(group.Key)))
    {
        var file = provider.Files.Values.FirstOrDefault(f => f.Path.Contains("/GameFeatures/") && f.Path.EndsWith($"/{plugin.Key}/Content/GameFeatureData.uasset", StringComparison.OrdinalIgnoreCase));
        // 16.00 (CL 15685441): the first export of BattlepassS16's is one of its Actions, so it is picked by name.
        var feature = file is not null && provider.TryLoadPackage(file.Path, out var featurePackage)
            ? JsonNode.Parse(JsonConvert.SerializeObject(featurePackage.GetExports().FirstOrDefault(e => e.Name == "GameFeatureData") ?? featurePackage.GetExports().First())) : null;
        var scans = (feature?["Properties"]?["PrimaryAssetTypesToScan"] as JsonArray ?? []).SelectMany(scan => (scan!["Directories"] as JsonArray ?? [])
            .Select(directory => (Type: scan["PrimaryAssetType"]?.ToString(), Path: $"/{plugin.Key}/{directory!["Path"]!.ToString().Trim('/')}".TrimEnd('/') + "/"))).ToList();
        var creativePlugin = System.Text.RegularExpressions.Regex.IsMatch(plugin.Key, "^CR[DGP]_");
        var byType = new SortedDictionary<string, SortedSet<string>>(StringComparer.Ordinal);
        foreach (var asset in plugin)
        {
            var tags = asset.TagsAndValues.ToDictionary(tag => tag.Key.Text, tag => tag.Value);
            if (!tags.TryGetValue("PrimaryAssetType", out var type) || !tags.TryGetValue("PrimaryAssetName", out var name) || !(pluginTypes.Contains(type) || (creativePlugin && listsPlaysets && type == "Playset"))) continue;
            if (!scans.Any(scan => scan.Type == type && asset.PackageName.Text.StartsWith(scan.Path, StringComparison.OrdinalIgnoreCase)))
            {
                if (!creativePlugin) unscanned.Add(name.ToLowerInvariant());
                continue;
            }
            if (creativePlugin)
            {
                if (type == "Playset") { playsetItems.Add(name); continue; }
                var placer = type == "Consumable" && provider.Files.Values.FirstOrDefault(f => f.Path.EndsWith($"/{plugin.Key}/Content/{asset.PackageName.Text[(plugin.Key.Length + 2)..]}.uasset", StringComparison.OrdinalIgnoreCase)) is { } itemFile
                    ? Definition(itemFile.Path, itemType => itemType == "FortPlaysetGrenadeItemDefinition") : null;
                if (placer is not null && System.Text.RegularExpressions.Regex.Match(placer.ToJsonString(), "\"(/[^\"]*/PID_[^\".]*)") is { Success: true } placedPlayset) playsets[placedPlayset.Groups[1].Value.Split('/').Last()] = name;
                continue;
            }
            if (!byType.TryGetValue(type, out var names)) byType[type] = names = new SortedSet<string>(StringComparer.OrdinalIgnoreCase);
            names.Add(name);
            found.Add(name);
        }
        if (byType.Count > 0) pluginAssets[plugin.Key] = byType;
    }
    var unknown = unknownItems.Union(unscanned.Where(name => !found.Contains(name))).Order(StringComparer.Ordinal).ToList();
    foreach (var (type, names) in leftOutItems) if (names.Count > 0) ownItems[type] = names;
    ownItems["LeftOut"] = refused.Except(unknown).ToList();
    foreach (var (key, names) in new (string, object)[] { ("AthenaGadget", creativeAssets["AthenaGadget"]), ("Consumable", creativeAssets["Consumable"]), ("Ammo", leftOutItems["Ammo"]), ("Trap", leftOutItems["Trap"]), ("Weapon", leftOutItems["Weapon"]), ("WorldItem", leftOutItems["WorldItem"]), ("Playsets", playsets), ("Unknown", unknown), ("Plugins", pluginAssets) })
        ownItems[key] = names;
    if (playsetItems.Count > 0) ownItems["PlaysetItems"] = playsetItems;
}

Directory.CreateDirectory(output);
var options = new JsonSerializerOptions { WriteIndented = true };
File.WriteAllText(Path.Combine(output, "creativeitems.json"), JsonSerializer.Serialize(creativeItems, options) + "\n");
File.WriteAllText(Path.Combine(output, "creativeassets.json"), JsonSerializer.Serialize(ownItems, options) + "\n");
File.WriteAllText(Path.Combine(output, "creativeplots.json"), JsonSerializer.Serialize(creativePlots, options) + "\n");
File.WriteAllText(Path.Combine(output, "alterations.json"), JsonSerializer.Serialize(alterationTables, options) + "\n");
File.WriteAllText(Path.Combine(output, "accountlevels.json"), JsonSerializer.Serialize(accountLevels, options) + "\n");
// What a match's score is worth in Commander XP (src/profiles/xp.js): Cert 0.612901, 1.7.2 0.410644, 2.2+ 4.106437.
File.WriteAllText(Path.Combine(output, "xprates.json"), JsonSerializer.Serialize(new SortedDictionary<string, object>(StringComparer.Ordinal)
{
    ["linearEnd"] = gameData["Properties"]?["LinearEnd"]?.GetValue<double>() ?? 0,
    ["scoreToXpLinearRate"] = gameData["Properties"]?["ScoreToXPLinearRate"]?.GetValue<double>() ?? 0
}, options) + "\n");
// XP conning (src/profiles/xp.js xpConningRate): UGameData XPConningTable's rows (1.x ConningTables by total skill points,
// 11.40+ AccountLevelConning by account level) as [time, value] keys, a key dropped where its neighbours hold its value
// (every curve is linear with constant extrapolation, so that loses nothing), the thresholds, and for a skill point table
// ConningSPBuckets' YellowMedian and SkillPointItemDef's template id. {} for a build without the table.
var xpConning = new SortedDictionary<string, object>(StringComparer.Ordinal);
if (gameData["Properties"]?["XPConningTable"] is JsonNode conningReference && provider.TryLoadPackage(PackageFile(conningReference), out var conningPackage))
{
    static List<double[]> ConningKeys(JsonNode row)
    {
        var keys = row["Keys"]!.AsArray().Select(k => new[] { k!["Time"]!.GetValue<double>(), double.Parse(k["Value"]!.GetValue<double>().ToString("G6")) }).ToList();
        return keys.Where((key, i) => i == 0 || i == keys.Count - 1 || !(keys[i - 1][1] == key[1] && keys[i + 1][1] == key[1])).ToList();
    }
    var conningTable = JsonNode.Parse(JsonConvert.SerializeObject(conningPackage.GetExports().First(e => e.ExportType == "CurveTable")))!;
    var tableName = conningTable["Name"]!.GetValue<string>();
    xpConning["table"] = tableName;
    xpConning["rows"] = new SortedDictionary<string, object>(conningTable["Rows"]!.AsObject().ToDictionary(row => row.Key, row => (object)ConningKeys(row.Value!)), StringComparer.Ordinal);
    foreach (var name in new[] { "LowXpConningValue", "VeryLowXpConningValue", "NoXpConningValue" })
        xpConning[char.ToLowerInvariant(name[0]) + name[1..]] = gameData["Properties"]?[name]?.GetValue<double>() ?? 0;
    if (tableName != "AccountLevelConning" && provider.TryLoadPackage("FortniteGame/Content/Balance/DataTables/ConningSPBuckets.uasset", out var bucketsPackage))
    {
        var buckets = JsonNode.Parse(JsonConvert.SerializeObject(bucketsPackage.GetExports().First(e => e.ExportType == "CurveTable")))!;
        xpConning["parSkillPoints"] = ConningKeys(buckets["Rows"]!["YellowMedian"]!);
        var skillPointFile = ContentPaths.ToGame(PackageFile(gameData["Properties"]!["SkillPointItemDef"])[..^".uasset".Length]);
        xpConning["skillPointItem"] = assetTypes.TemplateId($"{skillPointFile}.{Path.GetFileName(skillPointFile)}");
    }
}
File.WriteAllText(Path.Combine(output, "xpconning.json"), JsonSerializer.Serialize(xpConning, options) + "\n");
File.WriteAllText(Path.Combine(output, "upgrades.json"), JsonSerializer.Serialize(upgrades, options) + "\n");
File.WriteAllText(Path.Combine(output, "expeditions.json"), JsonSerializer.Serialize(new SortedDictionary<string, object>(StringComparer.Ordinal)
{
    ["expeditions"] = expeditions, ["recipes"] = expeditionRecipes, ["slots"] = expeditionSlots, ["criteria"] = expeditionCriteria
}, options) + "\n");
var collectionBook = new SortedDictionary<string, object>(StringComparer.Ordinal)
{
    ["pages"] = bookPages, ["sections"] = bookSections, ["slots"] = bookSlots, ["weights"] = bookWeights,
    ["rarityFactor"] = rarityFactor, ["levels"] = bookLevels
};
if (bookRecipes.Count > 0) collectionBook["recipes"] = bookRecipes;
if (unslotCost.Count > 0) collectionBook["unslotCost"] = unslotCost;
File.WriteAllText(Path.Combine(output, "collectionbook.json"), JsonSerializer.Serialize(collectionBook, options) + "\n");
File.WriteAllText(Path.Combine(output, "quests.json"), JsonSerializer.Serialize(quests, options) + "\n");
File.WriteAllText(Path.Combine(output, "items.json"), JsonSerializer.Serialize(items, options) + "\n");
File.WriteAllText(Path.Combine(output, "dailyrewards.json"), JsonSerializer.Serialize(dailyRewards, options) + "\n");
File.WriteAllText(Path.Combine(output, "characters.json"), ContentPaths.OldNames(JsonSerializer.Serialize(characters, options)) + "\n");
File.WriteAllText(Path.Combine(output, "workers.json"), ContentPaths.OldNames(JsonSerializer.Serialize(workerData, options)) + "\n");
File.WriteAllText(Path.Combine(output, "newaccount.json"), JsonSerializer.Serialize(newAccount, options) + "\n");
File.WriteAllText(Path.Combine(output, "cardpacks.json"), JsonSerializer.Serialize(cardPacks, options) + "\n");
File.WriteAllText(Path.Combine(output, "homebasenodes.json"), JsonSerializer.Serialize(new SortedDictionary<string, object>(StringComparer.Ordinal) { ["nodes"] = nodes, ["pages"] = pages }, options) + "\n");
File.WriteAllText(Path.Combine(output, "inventory.json"), JsonSerializer.Serialize(new SortedDictionary<string, object>(StringComparer.Ordinal)
{
    ["nodes"] = inventoryNodes, ["buffs"] = inventoryBuffs
}, options) + "\n");
var research = new SortedDictionary<string, object>(StringComparer.Ordinal)
{
    ["collectors"] = collectors, ["nodes"] = researchNodes, ["buffs"] = researchBuffs
};
// 6.30's (CL 4573096) Research page: the homebase manager's ResearchSystemUpgradesTable (Research/ResearchSystem, a curve
// table: each FORT stat's cost and bonus by level, e.g. fortitude_cost) as `stats`, rows by level as the other curves.
if (manager["ResearchSystemUpgradesTable"] is { } researchTable) research["stats"] = Curves(provider, PackageFile(researchTable));
File.WriteAllText(Path.Combine(output, "research.json"), JsonSerializer.Serialize(research, options) + "\n");
File.WriteAllText(Path.Combine(output, "squads.json"), JsonSerializer.Serialize(squads, options) + "\n");
File.WriteAllText(Path.Combine(output, "banners.json"), JsonSerializer.Serialize(banners, options) + "\n");
File.WriteAllText(Path.Combine(output, "transmog.json"), JsonSerializer.Serialize(transmogKeys, options) + "\n");
File.WriteAllText(Path.Combine(output, "fabricator.json"), JsonSerializer.Serialize(fabricator, options) + "\n");
File.WriteAllText(Path.Combine(output, "objectivestats.json"), JsonSerializer.Serialize(objectiveStats, options) + "\n");
// The Theater.* gameplay tags the build defines (Balance/GameplayTags tables): 1.7.2's ActivitiesTags adds
// Theater.MainProgression, which its quest driven missions (SharedMissionLists TheaterTagQuery) need on a theater.
var theaterTags = new SortedSet<string>(StringComparer.Ordinal);
foreach (var file in provider.Files.Values.Where(f => f.Extension == "uasset" && ContentPaths.IsContent(f.Path, "Balance/GameplayTags/")))
{
    if (!provider.TryLoadPackage(file, out var tagPackage)) continue;
    var tagTable = tagPackage.GetExports().FirstOrDefault(e => e.ExportType.EndsWith("DataTable"));
    if (tagTable is null) continue;
    foreach (var (_, row) in JsonNode.Parse(JsonConvert.SerializeObject(tagTable))!["Rows"]?.AsObject() ?? [])
    {
        if (row?["Tag"]?.GetValue<string>() is { } tag && tag.StartsWith("Theater.", StringComparison.Ordinal)) theaterTags.Add(tag);
    }
}

var world = new SortedDictionary<string, object>(StringComparer.Ordinal)
{
    ["zoneThemes"] = zoneThemes, ["missionGenerators"] = missionGenerators, ["primaryMissions"] = primaryMissions, ["questPaths"] = questPaths, ["difficulties"] = difficulties,
    ["mapPins"] = mapPins, ["globeSockets"] = globeSockets, ["missionAlerts"] = missionAlerts,
    ["dailyMissionAlertQuota"] = dailyMissionAlertQuota, ["missionAlertCategories"] = missionAlertCategories,
    ["missionAlertSpreads"] = missionAlertSpreads
};
if (theaterTags.Count > 0) world["theaterTags"] = theaterTags;
// The packages of world info's kinds that 15.30 has in the plugin alone, by their old names, which world.json keeps: the backend's own zones
// (src/world) are written with them on every build, and src/gamedata/world.js toBuildPaths sends the build its names.
var movedPackages = ContentPaths.Moved(provider.Files.Values.Where(f => f.Extension == "uasset").Select(f => f.PathWithoutExtension),
    "World/ZoneThemes/", "World/MissionGens/", "Environments/WorldMap/Blueprints/", "UI/Frontend/", "UI/Icons/", "UI/Foundation/Textures/Buttons/", "Quests/");
if (movedPackages.Count > 0) world["movedPackages"] = movedPackages;
File.WriteAllText(Path.Combine(output, "world.json"), ContentPaths.OldNames(JsonSerializer.Serialize(world, options)) + "\n");

// Battle Royale's (athena.json), from 1.8 (CL 3724489), the first build with an athena profile; earlier builds write it
// empty. Its cosmetics (Athena/Items/Cosmetics, the test characters of 00_TestAssets left out), its quests
// (Athena/Items/Quests, which the quest loop above doesn't scan: they are granted to the athena profile) and the season
// levels (AthenaGameData's SeasonXpLevelsTable, FAthenaLevelUpData rows).
var athenaCosmetics = new SortedDictionary<string, object>(StringComparer.Ordinal);
var athenaQuests = new SortedDictionary<string, object>(StringComparer.Ordinal);
var athenaLevels = new List<object>();
SortedDictionary<string, object>? athenaSeason = null;
var challengeSchedules = new SortedDictionary<string, object>(StringComparer.Ordinal);
var challengeBundles = new SortedDictionary<string, object>(StringComparer.Ordinal);
var rewardGraphs = new SortedDictionary<string, object>(StringComparer.Ordinal);
// A bundle's own event flag (CalendarEventTag), for a schedule that names only its calendar event (below).
var bundleEventTags = new Dictionary<string, string>(StringComparer.Ordinal);
// The earlier seasons' challenge schedules that their season's end doesn't take, by id, with that season's number.
var keptSchedules = new SortedDictionary<string, int>(StringComparer.Ordinal);
var variantTokens = new SortedDictionary<string, object>(StringComparer.Ordinal);
var testCosmetics = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { "DynamicsTestGlider", "Glider_ProxyTest", "Glider_TestStaticParts", "Pickaxe_ID_zzz_StatDebugger", "Dev_Test_Pickaxe_StatDebugger",
    "Dev_Test_Pickaxe", "SPID_000_TestSpray", "TOY_000_TestToy" };
var cosmeticKeys = new List<(string TemplateId, string Class, string AssetName, string? Hero, string? Icon, string DisplayName)>();
foreach (var file in provider.Files.Values.Where(f => f.Extension == "uasset"
    && (f.Path.StartsWith("FortniteGame/Content/Athena/Items/", StringComparison.OrdinalIgnoreCase) || ContentPaths.IsSeasonItem(f.Path))))
{
    // The test characters: 00_TestAssets, and from 3.2 (CL-3935073) Characters/Dev_TestAsset. 3.5 (CL-4000805) adds test
    // gliders (DynamicsTestGlider, Glider_ProxyTest, Glider_TestStaticParts: "Glider", Handmade) and a debug harvesting tool
    // (Pickaxe_ID_zzz_StatDebugger, "Use to debug in-match progressive cosmetics", bNeverPersisted), left out the same way;
    // 3.6 (CL-4019403) renames that tool Dev_Test_Pickaxe_StatDebugger. 4.0 (CL-4039451) adds a test harvesting tool
    // (Dev_Test_Pickaxe, "Test Pickaxe") and a test spray (SPID_000_TestSpray, "Test Spray"), left out too, and 5.0
    // (CL-4214610) a test toy (TOY_000_TestToy).
    if (file.Path.Contains("/00_TestAssets/", StringComparison.OrdinalIgnoreCase) || file.Path.Contains("/Dev_TestAsset.", StringComparison.OrdinalIgnoreCase)) continue;
    if (testCosmetics.Contains(Path.GetFileNameWithoutExtension(file.Path))) continue;
    var gamePath = ContentPaths.ToGame(file.PathWithoutExtension);
    var assetName = gamePath.Split('/').Last();
    if (!provider.TryLoadPackage(file, out var package)) continue;
    var export = package.GetExports().FirstOrDefault(e => e.Name.Equals(assetName, StringComparison.OrdinalIgnoreCase));
    if (export is null) continue;
    var properties = JsonNode.Parse(JsonConvert.SerializeObject(export))!["Properties"] ?? new JsonObject();
    // 7.20 (CL 4727874) makes the daily challenges (Athena/Items/Quests/DailyQuests) UAthenaDailyQuestDefinition, a
    // UFortQuestItemDefinition whose constructor sets what their assets set before: QuestType AthenaDailyQuest, Rewards
    // AccountResource:athenaseasonalxp x 500 and AccountResource:athenabattlestar x 5, HiddenRewards
    // Token:athena_dailychallenge_token x 1 (7.20's exe, the class's InternalConstructor). An asset keeps only what it
    // changes from those, so a property it leaves out takes the constructor's.
    if (export.ExportType == "AthenaDailyQuestDefinition" && properties is JsonObject daily)
    {
        daily["QuestType"] ??= "EFortQuestType::AthenaDailyQuest";
        daily["Rewards"] ??= new JsonArray(
            new JsonObject { ["ItemPrimaryAssetId"] = new JsonObject { ["PrimaryAssetType"] = new JsonObject { ["Name"] = "AccountResource" }, ["PrimaryAssetName"] = "athenaseasonalxp" }, ["Quantity"] = 500 },
            new JsonObject { ["ItemPrimaryAssetId"] = new JsonObject { ["PrimaryAssetType"] = new JsonObject { ["Name"] = "AccountResource" }, ["PrimaryAssetName"] = "athenabattlestar" }, ["Quantity"] = 5 });
        daily["HiddenRewards"] ??= new JsonArray(new JsonObject { ["TemplateId"] = "Token:athena_dailychallenge_token", ["Quantity"] = 1 });
    }
    // 11.00 (CL 9603448, Chapter 2 Season 1) adds the Feats (Athena/Items/Quests/Feats, UFortFeatItemDefinition: a
    // UFortQuestItemDefinition with FeatSeries), the Career screen's timeline, written as quests with feat.
    if (export.ExportType is "FortQuestItemDefinition" or "AthenaDailyQuestDefinition" or "FortFeatItemDefinition")
    {
        var quest = (SortedDictionary<string, object>)Quest(properties, assetTypes);
        if (export.ExportType == "FortFeatItemDefinition") quest["feat"] = true;
        // Season 15's Milestones count the finished quests by rarity (profiles/athena.js giveRarityToken).
        if (ContentPaths.IsSeasonItem(file.Path) && Enum(properties["Rarity"]) is { } rarity) quest["rarity"] = rarity;
        if (properties["Category"]?["RowName"]?.GetValue<string>() is { } category and not "None") quest["category"] = category;
        if (properties["Weight"]?.GetValue<float>() is float weight) quest["weight"] = weight;
        // 3.0's (CL 3901517) challenge bundles' quests (EFortQuestType::AthenaChallengeBundleQuest) can be done by some of
        // their objectives: "Land at different named locations" lists all 18 and is done at ObjectiveCompletionCount.
        // So can the others: Season 13's Weapon Specialist Legacies (2 to 6 of 7 weapons) and Quick Challenges.
        if (properties["ObjectiveCompletionCount"]?.GetValue<int>() is int completionCount and > 0
            && ((string)quest["type"] == "AthenaChallengeBundleQuest" || completionCount < ((List<SortedDictionary<string, object>>)quest["objectives"]).Count))
            quest["objectiveCompletionCount"] = completionCount;
        // 3.0's "in a single match" challenges (bAthenaMustCompleteInSingleMatch): the server's quest manager keeps no
        // progress of theirs from a match that didn't complete them (UFortQuestManager::UpdateStatsForSingleMatchQuests).
        if (properties["bAthenaMustCompleteInSingleMatch"]?.GetValue<bool>() == true)
            quest["singleMatch"] = true;
        // 5.40's "in different matches" challenges (bAthenaUpdateObjectiveOncePerMatch): a match moves each objective once.
        if (properties["bAthenaUpdateObjectiveOncePerMatch"]?.GetValue<bool>() == true)
            quest["oncePerMatch"] = true;
        AddTableRewards(quest, provider, properties, export.Name, rewardTables, ContentPaths.IsSeasonItem(file.Path));
        athenaQuests[export.Name.ToLowerInvariant()] = quest;
        continue;
    }
    // 11.30 (CL 10708866) adds the reward graphs (UAthenaRewardEventGraph, Athena/Items/RewardGraph): 11.31's Winterfest is the
    // Winterfest Lodge's presents, opened with UFortMcpProfileAthena::UnlockRewardNode. Written as rewardGraphs by the
    // asset's name (its template id AthenaRewardGraph:<name>): its calendar event, the reward key and its counts, and each
    // node (FRewardNode) with its keys, parents and rewards, each reward's gift box with its format data as params.
    if (export.ExportType == "AthenaRewardEventGraph")
    {
        var graph = new SortedDictionary<string, object>(StringComparer.Ordinal)
        {
            ["calendarEventName"] = properties["CalendarEventName"]?.GetValue<string>() ?? "",
            ["eventFlag"] = properties["CalendarEventType"]?.GetValue<string>() ?? "",
            ["rewardKey"] = properties["RewardKey"] is { } key and not JsonArray && AssetPath(key) is { Length: > 0 } keyPath and not "None" ? assetTypes.TemplateId(ObjectPath(keyPath)) : "",
            ["rewardKeysInternally"] = properties["bRewardKeysInternally"]?.GetValue<bool>() ?? false,
            ["rewardKeyMaxCount"] = properties["RewardKeyMaxCount"]?.GetValue<int>() ?? 0,
            ["rewardKeyInitialCount"] = properties["RewardKeyInitialCount"]?.GetValue<int>() ?? 0,
            ["nodes"] = (properties["Rewards"]?.AsArray() ?? []).Select(node => (object)new SortedDictionary<string, object>(StringComparer.Ordinal)
            {
                ["node"] = node!["NodeTag"]?["TagName"]?.GetValue<string>() ?? "",
                ["keyCount"] = node["KeyCount"]?.GetValue<int>() ?? 0,
                ["minKeyCountToUnlock"] = node["MinKeyCountToUnlock"]?.GetValue<int>() ?? 0,
                ["daysFromEventStartToUnlock"] = node["DaysFromEventStartToUnlock"]?.GetValue<int>() ?? 0,
                ["parentNodes"] = (node["ParentNodes"]?.AsArray() ?? []).Select(parent => parent!.GetValue<string>()).ToList(),
                ["childNodes"] = (node["ChildNodes"]?.AsArray() ?? []).Select(child => child!.GetValue<string>()).ToList(),
                ["grantedAtGraphDestruction"] = node["bGrantedAtGraphDestruction"]?.GetValue<bool>() ?? false,
                ["rewards"] = (node["Rewards"]?.AsArray() ?? []).Select(reward =>
                {
                    var entry = new SortedDictionary<string, object>(StringComparer.Ordinal)
                    {
                        ["templateId"] = reward!["TemplateId"]?.GetValue<string>() is { Length: > 0 } templateId ? templateId : assetTypes.TemplateId(ObjectPath(AssetPath(reward["ItemDefinition"]))),
                        ["quantity"] = reward["Quantity"]?.GetValue<int>() ?? 1
                    };
                    if (reward["RewardGiftBox"]?["GiftBoxToUse"] is { } box && AssetName(AssetPath(box)) is { Length: > 0 } giftBox and not "None")
                    {
                        entry["giftBox"] = $"GiftBox:{giftBox.ToLowerInvariant()}";
                        var giftParams = new SortedDictionary<string, object>(StringComparer.Ordinal);
                        foreach (var data in reward["RewardGiftBox"]!["GiftBoxFormatData"]?.AsArray() ?? [])
                            if (data?["StringAssetType"]?.GetValue<string>() is { Length: > 0 } name) giftParams[name] = data["StringData"]?.GetValue<string>() ?? "";
                        if (giftParams.Count > 0) entry["giftBoxParams"] = giftParams;
                    }
                    return (object)entry;
                }).ToList()
            }).ToList()
        };
        // 12.00 (CL 11556442) makes RewardKey a list (FRewardKeyData {Key, NodeTagMatchReq, RewardKeyMaxCount,
        // RewardKeyInitialCount}), one key per tier of nodes, each node naming its RequiredKey: S12_HeroSelections, Maya's
        // (DesertOpsCamo) customization, AthenaToken_BRS12_HeroSelection_01 to _10 for ERG.Node.Tier01 to Tier10. Written as
        // rewardKeys, with each node's requiredKey; a graph with the single key of 11.30 to 11.50 extracts as before.
        if (properties["RewardKey"] is JsonArray keys)
        {
            string KeyId(JsonNode? reference) => reference is not null && AssetPath(reference) is { Length: > 0 } path and not "None" ? assetTypes.TemplateId(ObjectPath(path)) : "";
            graph["rewardKeys"] = keys.OfType<JsonObject>().Select(entry => (object)new SortedDictionary<string, object>(StringComparer.Ordinal)
            {
                ["templateId"] = KeyId(entry["Key"]),
                ["nodeTagMatch"] = entry["NodeTagMatchReq"]?["TagName"]?.GetValue<string>() ?? "",
                ["maxCount"] = entry["RewardKeyMaxCount"]?.GetValue<int>() ?? 0,
                ["initialCount"] = entry["RewardKeyInitialCount"]?.GetValue<int>() ?? 0
            }).ToList();
            var graphNodes = (List<object>)graph["nodes"];
            var sourceNodes = properties["Rewards"]?.AsArray() ?? [];
            for (var index = 0; index < graphNodes.Count && index < sourceNodes.Count; index++)
                ((SortedDictionary<string, object>)graphNodes[index])["requiredKey"] = KeyId(sourceNodes[index]?["RequiredKey"]);
        }
        rewardGraphs[export.Name.ToLowerInvariant()] = graph;
        continue;
    }
    // 3.0's (CL 3901517, Season 3) challenges: UFortChallengeBundleScheduleDefinition (Athena/Items/ChallengeBundleSchedules)
    // and UFortChallengeBundleItemDefinition (Athena/Items/ChallengeBundles), written below when the season grants any.
    if (export.ExportType == "FortChallengeBundleScheduleDefinition")
    {
        var schedule = new SortedDictionary<string, object>(StringComparer.Ordinal)
        {
            // Season 8's builds name it CategoryTag instead, a gameplay tag written as is (8.20's and 8.30's
            // BundleSchedule_Styles_* and the seasons' progressive schedules: ChallengeCategory.Style); 8.00's and 8.20's
            // overlays were made before this, so they have "".
            ["category"] = properties["CategoryID"]?.GetValue<string>() ?? properties["CategoryTag"]?["TagName"]?.GetValue<string>() ?? "",
            ["bundles"] = (properties["ScheduleEntries"]?.AsArray() ?? []).Select(entry => (object)new SortedDictionary<string, object>(StringComparer.Ordinal)
            {
                ["bundle"] = AssetName(AssetPath(entry!["ChallengeBundle"])).ToLowerInvariant(),
                ["unlockType"] = Enum(entry["UnlockType"]) ?? "OnScheduleGranted",
                ["unlockValue"] = entry["UnlockValue"]?.GetValue<int>() ?? 0
            }).ToList()
        };
        // 5.10 (CL 4240749) adds an event's schedule, Schedule_Birthday2018_BR, which no tier gives: it names the event
        // flag it runs with (EventName, EventFlag.Anniversary2018_BR), written as eventName.
        if (properties["EventName"]?.GetValue<string>() is { Length: > 0 } eventName and not "None") schedule["eventName"] = eventName;
        // 8.20 (CL 5625478) names it CalendarEventTag, a gameplay tag (Schedule_LTM_Heist_V2: EventFlag.LTM_HighStakes),
        // with CalendarEventName beside it (CalendarEvent_Season8_HighStakes).
        else if (properties["CalendarEventTag"]?.GetValue<string>() is { Length: > 0 } eventTag and not "None") schedule["eventName"] = eventTag;
        // CleanUpOnBundleCompletion (the MCP template's static_cleanup_on_bundle_completion): a schedule that leaves the
        // profile once its bundle is completed, written as cleanUpOnBundleCompletion when set (5.40's Schedule_LTM_Heist,
        // the seasons' ProgressiveA and B schedules from Season 5, the Styles schedules).
        if (properties["CleanUpOnBundleCompletion"]?.GetValue<bool>() == true) schedule["cleanUpOnBundleCompletion"] = true;
        challengeSchedules[export.Name.ToLowerInvariant()] = schedule;
        continue;
    }
    if (export.ExportType == "FortChallengeBundleItemDefinition")
    {
        // 5.0 (CL 4214610, Season 5) replaces a quest's bGrantWithBundle with QuestUnlockType
        // (EChallengeBundleQuestUnlockType): GrantWithBundle, or RequiresBattlePass for the weekly challenges only the Battle
        // Pass gives ("The first 3 challenges will be available for free while the last 4 are only available if you own the
        // Battle Pass"), written as grantWithBundle with requiresBattlePass. Its bundles' rewards are steps,
        // BundleCompletionRewards [{CompletionCount, Rewards}] (-1: every quest), written as completionSteps
        // [{count, rewards}] in place of CompletionThreshold and CompletionRewards; a NonExportedFakeReward (the
        // cumulative bundle's Mystery Item, AthenaMysteryTokenSeason5) is only shown, so it is left out. A reward that
        // names the gift box it comes in (GiftBoxToUse: GB_ChallengeComplete, "You have received a reward for completing
        // the ... Challenge") carries it as giftBox, the box's template id.
        var bundle = new SortedDictionary<string, object>(StringComparer.Ordinal)
        {
            ["quests"] = (properties["QuestInfos"]?.AsArray() ?? []).Select(info =>
            {
                var unlock = Enum(info!["QuestUnlockType"]);
                var quest = new SortedDictionary<string, object>(StringComparer.Ordinal)
                {
                    ["quest"] = AssetName(AssetPath(info["QuestDefinition"])).ToLowerInvariant(),
                    ["grantWithBundle"] = info["bGrantWithBundle"]?.GetValue<bool>() ?? unlock is "GrantWithBundle" or "RequiresBattlePass"
                };
                if (unlock == "RequiresBattlePass") quest["requiresBattlePass"] = true;
                // bStartActive false: the quest is given Inactive (EFortQuestState 0) until the player picks it
                // (ToggleQuestActiveState). 12.00 (CL 11556442): MissionBundle_S12_AB_Skulldude's Ghost and Shadow quests.
                if (info["bStartActive"]?.GetValue<bool>() == false) quest["startActive"] = false;
                // 7.10 (CL 4667333) adds DaysFromEventStart: a quest of an event's bundle that comes UnlockValue days after the
                // event began (QuestBundle_14DaysOfFortnite: the first with the bundle, one more each day to the fourteenth),
                // written as unlockType and unlockValue.
                // 10.00 (CL 7704164, Season X) adds the Missions' two: ChallengesCompletedToUnlock, a quest that comes once
                // UnlockValue of the bundle's quests are done (MissionBundle_S10_01A's fourth at one, the next at two...),
                // and BundleLevelup, a prestige quest that comes once the bundle has levelled up UnlockValue times (the
                // BundleCompletionRewards step marked bBundlePrestige, its seventh), both written as unlockType and unlockValue.
                if (unlock is "DaysFromEventStart" or "ChallengesCompletedToUnlock" or "BundleLevelup")
                {
                    quest["unlockType"] = unlock;
                    quest["unlockValue"] = info["UnlockValue"]?.GetValue<int>() ?? 0;
                }
                // And a quest's own gift box (its GiftBoxToUse: GB_14DaysofFortnite, the box each day's reward is shown in),
                // written as giftBox, the box's template id; earlier bundles name none.
                if (GiftBoxToUse(info) is { } questBox && AssetName(AssetPath(questBox)) is { Length: > 0 } questBoxName and not "None")
                    quest["giftBox"] = $"GiftBox:{questBoxName.ToLowerInvariant()}";
                return (object)quest;
            }).ToList(),
            ["completionThreshold"] = properties["CompletionThreshold"]?.GetValue<int>() ?? 0,
            ["completionRewards"] = RewardList(properties["CompletionRewards"]?["Rewards"], assetTypes, giftBoxes: true),
            ["visualStyle"] = Enum(properties["VisualStyle"]) ?? ""
        };
        if (properties["BundleCompletionRewards"] is JsonArray steps)
        {
            // 10.00's (CL 7704164) bBundlePrestige marks the step that levels the bundle up (a Mission's seventh: its prestige
            // quests come, BundleLevelup), written as prestige when set.
            bundle["completionSteps"] = steps.OfType<JsonObject>().Select(step =>
            {
                var entry = new SortedDictionary<string, object>(StringComparer.Ordinal)
                {
                    ["count"] = step["CompletionCount"]?.GetValue<int>() ?? -1,
                    ["rewards"] = RewardList(new JsonArray((step["Rewards"]?.AsArray() ?? []).OfType<JsonObject>()
                        .Where(reward => Enum(reward["RewardType"]) != "NonExportedFakeReward").Select(reward => reward.DeepClone()).ToArray()), assetTypes, giftBoxes: true)
                };
                if (step["bBundlePrestige"]?.GetValue<bool>() == true) entry["prestige"] = true;
                return (object)entry;
            }).Where(step => ((List<object>)((SortedDictionary<string, object>)step)["rewards"]).Count > 0 || ((SortedDictionary<string, object>)step).ContainsKey("prestige")).ToList();
        }
        // 11.00 (CL 9603448): a bundle tagged ChallengeBundle.Token.Store.CompletionTimes (storeCompletionTimes) has the MCP
        // keep its quests' completions in a progress token (ChallengeBundleCompletionToken:ChallengeBundleProgressTracker,
        // UFortChallengeBundleProgressToken's bundle_template, completion_bits and completion_times) by their place in its
        // CareerQuestBitShifts, written as careerQuests; ChallengeBundle.Operation.DeleteQuestsOnCompletion
        // (deleteQuestsOnCompletion) has it take the quest done away. Season11_Feat_Bundle has both. Every bundle carries
        // CareerQuestBitShifts (an editor-made list), so only such a bundle's is written.
        // Core's server assets pak isn't read here, but the game loads its copy where it has one: 11.00 CL-9603448's
        // Season11_Feat_Bundle there has 43 entries (Feat_Season11_HideDumpster at 12), the build's pakchunk10_s2 42, and
        // gamedata/9603448/athena.json carries the 43 by hand (tests/build1100.test.js checks it). Keep it on a re-extract.
        var bundleTags = Strings(properties["GameplayTags"]);
        if (bundleTags.Contains("ChallengeBundle.Token.Store.CompletionTimes"))
        {
            bundle["storeCompletionTimes"] = true;
            bundle["careerQuests"] = (properties["CareerQuestBitShifts"]?.AsArray() ?? []).Select(quest => (object)AssetName(AssetPath(quest)).ToLowerInvariant()).ToList();
        }
        if (bundleTags.Contains("ChallengeBundle.Operation.DeleteQuestsOnCompletion")) bundle["deleteQuestsOnCompletion"] = true;
        challengeBundles[export.Name.ToLowerInvariant()] = bundle;
        if (properties["CalendarEventTag"]?.GetValue<string>() is { Length: > 0 } bundleTag and not "None") bundleEventTags[export.Name.ToLowerInvariant()] = bundleTag;
        continue;
    }
    // 4.0's (CL 4039451) cosmetic variant tokens (Athena/Items/CosmeticVariantTokens, FortVariantTokenType): Carbide's
    // progressive challenges give them, each unlocking one style (VariantNameTag) of a channel (VariantChanelTag, sic) on
    // its cosmetic_item, written below as athena.json variantTokens.
    if (export.ExportType == "FortVariantTokenType")
    {
        var tokenId = assetTypes.TemplateId($"{gamePath}.{export.Name}", export.ExportType, false) ?? $"CosmeticVariantToken:{export.Name.ToLowerInvariant()}";
        var cosmeticPath = properties["cosmetic_item"]?["ObjectPath"]?.GetValue<string>();
        var cosmeticClass = properties["cosmetic_item"]?["ObjectName"]?.GetValue<string>()?.Split('\'')[0];
        if (cosmeticPath is null) continue;
        var cosmeticGamePath = "/Game/" + cosmeticPath["FortniteGame/Content/".Length..].Split('.')[0];
        variantTokens[tokenId] = new SortedDictionary<string, object>(StringComparer.Ordinal)
        {
            ["cosmetic"] = assetTypes.TemplateId($"{cosmeticGamePath}.{cosmeticGamePath.Split('/').Last()}", cosmeticClass, false) ?? "",
            ["channel"] = VariantTagName(properties["VariantChanelTag"]),
            ["variant"] = VariantTagName(properties["VariantNameTag"]),
            ["giftBox"] = properties["bCreateGiftbox"]?.GetValue<bool>() ?? false
        };
        continue;
    }
    if (!ItemClasses.AthenaCosmetics.Contains(export.ExportType)) continue;
    var cosmeticId = assetTypes.TemplateId($"{gamePath}.{export.Name}", export.ExportType, false)!;
    var displayName = properties["DisplayName"]?["LocalizedString"]?.GetValue<string>() ?? export.Name;
    athenaCosmetics[cosmeticId] = new SortedDictionary<string, object>(StringComparer.Ordinal)
    {
        ["class"] = export.ExportType,
        ["name"] = displayName,
        ["rarity"] = Enum(properties["Rarity"]) ?? "Ordinary"
    };
    // bNeverPersisted (UFortItemDefinition, off by default for cosmetics): 11.00's synced emotes' halves (EID_HiFive_Sync,
    // EID_GoatDance_Sync and their owned versions), which the game plays and never saves to a profile.
    if (properties["bNeverPersisted"]?.GetValue<bool>() == true) ((SortedDictionary<string, object>)athenaCosmetics[cosmeticId])["neverPersisted"] = true;
    // BuiltInEmotes: the emotes an outfit, a pickaxe or a pet brings with it (src/gamedata/builtinemotes.js).
    var builtInEmotes = (properties["BuiltInEmotes"] as JsonArray ?? []).Select(emote => emote?["ObjectName"]?.GetValue<string>()?.Split('\'').ElementAtOrDefault(1)).OfType<string>()
        .Select(emote => $"AthenaDance:{emote.ToLowerInvariant()}").ToList();
    if (builtInEmotes.Count > 0) ((SortedDictionary<string, object>)athenaCosmetics[cosmeticId])["builtInEmotes"] = builtInEmotes;
    // Its set (the Cosmetics.Set.* gameplay tag's last part: 12.00's Tek, Terra and their gear are FalseEvolution), which the
    // item shop groups a day's featured offers by where the season's history records no tiles (store/itemshop.js).
    if (Strings(properties["GameplayTags"]).FirstOrDefault(tag => tag.StartsWith("Cosmetics.Set.", StringComparison.Ordinal)) is { } setTag)
        ((SortedDictionary<string, object>)athenaCosmetics[cosmeticId])["set"] = setTag["Cosmetics.Set.".Length..];
    // 4.0's styles (ItemVariants: FortCosmeticCharacterPartVariant and the like, the package's own exports): each channel
    // (VariantChannelTag) with its options' variant tags, the default (bIsDefault) and those unlocked from the start
    // (bStartUnlocked), as the athena profile's variants attribute names them (the tags' last part: "Progressive",
    // "Stage1"; 4.0's client puts "Cosmetics.Variant.Channel." and "Cosmetics.Variant.Property." back in front).
    if (properties["ItemVariants"] is JsonArray { Count: > 0 })
    {
        var channels = new List<object>();
        // The channels whose style is a value the player sets, channel -> kind (src/profiles/pickedstyles.js): one definition in place
        // of options (a locked one, Maya's colour, names bStartUnlocked false), or none for a number or a slider.
        var pickedChannels = new SortedDictionary<string, object>(StringComparer.Ordinal);
        foreach (var variantExport in package.GetExports().Where(e => e.ExportType is "FortCosmeticRichColorVariant" or "FortCosmeticItemTexture"
            or "FortCosmeticNumericalVariant" or "FortCosmeticFloatSliderVariant"))
        {
            var variant = JsonNode.Parse(JsonConvert.SerializeObject(variantExport))!["Properties"] ?? new JsonObject();
            if ((variant["InlineVariant"] ?? variant["ItemTextureVar"])?["bStartUnlocked"]?.GetValue<bool>() == false) continue;
            var kind = variantExport.ExportType switch
            {
                "FortCosmeticRichColorVariant" => "RichColor",
                "FortCosmeticItemTexture" => "ItemTexture",
                "FortCosmeticNumericalVariant" => "Numeric",
                _ => "FloatSlider"
            };
            // A colour's channel left out is its class's default, RichColor.
            var channel = variant["VariantChannelTag"] is null && kind == "RichColor" ? kind : VariantTagName(variant["VariantChannelTag"]);
            if (channel != "None") pickedChannels[channel] = kind;
        }
        if (pickedChannels.Count > 0) ((SortedDictionary<string, object>)athenaCosmetics[cosmeticId])["pickedVariants"] = pickedChannels;
        foreach (var variantExport in package.GetExports().Where(e => e != export && e.ExportType.StartsWith("FortCosmetic") && e.ExportType.EndsWith("Variant")))
        {
            var variant = JsonNode.Parse(JsonConvert.SerializeObject(variantExport))!["Properties"] ?? new JsonObject();
            var variantOptions = variant.AsObject().Where(p => p.Value is JsonArray).SelectMany(p => p.Value!.AsArray())
                .Where(o => o?["CustomizationVariantTag"] is not null).ToList();
            if (variantOptions.Count == 0) continue;
            channels.Add(new SortedDictionary<string, object>(StringComparer.Ordinal)
            {
                ["channel"] = VariantTagName(variant["VariantChannelTag"]),
                ["options"] = variantOptions.Select(o => VariantTagName(o!["CustomizationVariantTag"])).ToList(),
                ["default"] = variantOptions.Where(o => o!["bIsDefault"]?.GetValue<bool>() == true).Select(o => VariantTagName(o!["CustomizationVariantTag"])).FirstOrDefault()
                    ?? VariantTagName(variantOptions[0]!["CustomizationVariantTag"]),
                ["unlocked"] = variantOptions.Where(o => o!["bStartUnlocked"]?.GetValue<bool>() == true).Select(o => VariantTagName(o!["CustomizationVariantTag"])).ToList()
            });
        }
        if (channels.Count > 0) ((SortedDictionary<string, object>)athenaCosmetics[cosmeticId])["variants"] = channels;
    }
    // The back bling parts (CustomCharacterPart, CharacterPartType Backpack) an outfit wears built in, through its hero's
    // specializations (FortHeroSpecialization CharacterParts), and a back bling's own CharacterParts, as part names: 3.0
    // (CL 3901517) took 2.5's built-in back blings off their outfits (HS_032's Male_Commando_10) and made them back blings
    // of their own (BID_001_BlueSquire wears Male_Commando_10), which owners of the outfit were given (Core-Backend #203).
    if (export.ExportType == "AthenaCharacterItemDefinition" && properties["HeroDefinition"] is { } heroReference
        && BuiltInBackpackParts(provider, heroReference) is { Count: > 0 } builtIn)
        ((SortedDictionary<string, object>)athenaCosmetics[cosmeticId])["backpackParts"] = builtIn;
    if (export.ExportType == "AthenaBackpackItemDefinition" && (properties["CharacterParts"] as JsonArray)?.Count > 0)
        ((SortedDictionary<string, object>)athenaCosmetics[cosmeticId])["parts"] = properties["CharacterParts"]!.AsArray()
            .Where(part => part is not null).Select(part => AssetName(PackageFile(part)[..^".uasset".Length]).ToLowerInvariant()).ToList();
    // An outfit's hero (HID_027_Athena_Commando_F): its featured tile art is named after it.
    var hero =properties["HeroDefinition"]?["ObjectPath"]?.GetValue<string>()?.Split('/').Last().Split('.')[0];
    // Its locker icon (LargePreviewImage, a soft path, else SmallPreviewImage): T-Icon-Glider-001-L is Glider_ID_001's,
    // whose featured tile art is T-Featured-Glider-001.
    var icon = (properties["LargePreviewImage"]?.GetValueKind() == JsonValueKind.String ? properties["LargePreviewImage"]!.GetValue<string>()
        : properties["SmallPreviewImage"]?["ObjectPath"]?.GetValue<string>())?.Split('/').Last().Split('.')[0];
    cosmeticKeys.Add((cosmeticId, export.ExportType, export.Name, hero, icon is null ? null : IconKey(icon), displayName));
}
// The item shop's display assets: Catalog/DisplayAssets' FortMtxOfferData whose TileImage is Battle Royale art
// (UI/Foundation/Textures/BattleRoyale, or the locker icons of the emotes' DA_EID_<name>, UI/Foundation/Textures/Icons; the
// others are Save the World's founders and V-Bucks tiles), by the cosmetic they
// show, as the object path an offer's displayAssetPath names (src/store/itemshop.js). Nothing in either asset points to
// the other, so a display asset is matched by its names, DA_Featured_<key> and its tile T-Featured-<key> or
// T-AthenaSoldiers-<key>, compared without case or separators, the first rule with exactly one cosmetic winning:
// - the tile is the cosmetic's locker icon's featured twin, T-Featured-<key> for T-Icon-<key>(-L): the art itself, so it
//   comes first (1.8.2's DA_Featured_GliderMiG shows T-Featured-Glider-001, Aerial Assault One, Glider_ID_001's
//   T-Icon-Glider-001-L, not Raptor's Glider_MiG camo);
// - the key is the cosmetic's asset name (DA_Featured_GliderVoyager is Glider_Voyager; later builds' DA_Featured_CID_...),
//   then the same with the numbers' leading zeros dropped (1.11's DA_Featured_Pickaxe_ID_11_Medieval is Pickaxe_ID_011_Medieval);
// - the key is an outfit's hero (T-AthenaSoldiers-HID-029-Athena-Commando-F-Halloween is CID_029's HID_029_...), then
//   names the hero's number (1.11's DA_Featured_SMaleHID050, tile T-AthenaSoldiers-HID-050-M, is HID_050's Crackshot);
// - the key is the cosmetic's type and a word of its asset name (PickaxeHalloween is HalloweenScythe, Reaper, the one
//   pickaxe with "halloween" in it; Batsickle is SickleBatPickaxe). A word, not a number: 1.11's tile T-Featured-Pickaxe-11
//   isn't Pickaxe_ID_011 (it is Pickaxe_ID_019_Heart's, Tat Axe, whose locker icon is T-Icon-Pickaxes-SK-Pickaxe-11-L);
// - the key is the cosmetic's type and its display name (2.1's DA_Featured_PickaxeCliffhanger, tile
//   T-Featured-PickaxeCliffhanger, is SkiIcePickaxe, "Cliffhanger").
// Not every shop cosmetic has a display asset: 2.2's paks have none for Tracker, Desperado and the other Season 1 outfits
// whose art is their hero's locker icon (HID 009 to 016, 018, 021 to 023, 025), nor for most gliders (Raptor's Glider_MiG,
// Hot Rod...) and a few pickaxes; those keep the locker icon (Core-Backend #183).
// A display asset no rule matches, or two that match one cosmetic, is left out and listed, for a new rule.
static string Key(string name) => new string(name.Where(char.IsLetterOrDigit).ToArray()).ToLowerInvariant();
static string WithoutPrefix(string name, params string[] prefixes) =>
    prefixes.FirstOrDefault(p => name.StartsWith(p, StringComparison.OrdinalIgnoreCase)) is { } prefix ? name[prefix.Length..] : name;
// A key with its numbers' leading zeros dropped: 1.11's DA_Featured_Pickaxe_ID_11_Medieval is Pickaxe_ID_011_Medieval
// (Axecalibur; its tile, T-Featured-Pickaxe-20, is the featured twin of its locker icon T-Icon-Pickaxes-SK-Pickaxe-20-L).
static string Unpadded(string key) => Regex.Replace(key, @"(?<!\d)0+(?=\d)", "");
// The hero number in a name: an outfit's hero HID_024_Athena_Commando_F, 1.11's DA_Featured_SFemaleHID024 and its tile
// T-AthenaSoldiers-HID-024-Athena-Commando-F-L (Recon Specialist) all have 024.
static string? HeroNumber(string? name) => name is null ? null : Regex.Match(Key(name), @"hid(\d{3})") is { Success: true } m ? m.Groups[1].Value : null;
// A locker icon's name without its T-Icon- prefix and -L (large) suffix, as a key.
static string IconKey(string icon)
{
    var name = WithoutPrefix(icon, "T-Icon-", "T-Icon_", "T-");
    return Key(name.EndsWith("-L", StringComparison.OrdinalIgnoreCase) ? name[..^2] : name);
}
var athenaDisplayAssets = new SortedDictionary<string, string>(StringComparer.Ordinal);
var unmatchedDisplayAssets = new List<string>();
var displayAssetOwners = new Dictionary<string, string>(StringComparer.Ordinal);
foreach (var file in provider.Files.Values.Where(f => f.Extension == "uasset" && f.Path.StartsWith("FortniteGame/Content/Catalog/DisplayAssets/", StringComparison.OrdinalIgnoreCase)))
{
    var gamePath = ContentPaths.ToGame(file.PathWithoutExtension);
    var assetName = gamePath.Split('/').Last();
    if (!provider.TryLoadPackage(file, out var package)) continue;
    var export = package.GetExports().FirstOrDefault(e => e.ExportType == "FortMtxOfferData" && e.Name.Equals(assetName, StringComparison.OrdinalIgnoreCase));
    if (export is null) continue;
    var tile = JsonNode.Parse(JsonConvert.SerializeObject(export))!["Properties"]?["TileImage"]?["ResourceObject"]?["ObjectPath"]?.GetValue<string>();
    if (tile is null || !(tile.StartsWith("FortniteGame/Content/UI/Foundation/Textures/BattleRoyale/", StringComparison.OrdinalIgnoreCase)
        || tile.StartsWith("FortniteGame/Content/UI/Foundation/Textures/Icons/", StringComparison.OrdinalIgnoreCase))) continue;
    var tileName = tile.Split('/').Last().Split('.')[0];
    var keys = new[]
    {
        Key(WithoutPrefix(export.Name, "DA_Featured_", "DA_")),
        Key(WithoutPrefix(tileName, "T-Featured-", "T-AthenaSoldiers-", "T-"))
    }.Distinct().ToArray();
    // The tile as a locker icon's key: a featured tile is the featured twin of a locker icon, an icon tile (the emotes'
    // DA_EID_Dab, T-Icon-Emotes-E-Dab-L) is the locker icon itself.
    var featuredKey = tileName.StartsWith("T-Featured-", StringComparison.OrdinalIgnoreCase) ? Key(tileName["T-Featured-".Length..])
        : tileName.StartsWith("T-Icon-", StringComparison.OrdinalIgnoreCase) ? IconKey(tileName) : null;
    // A cosmetic class's type word: AthenaPickaxeItemDefinition's "pickaxe", AthenaCharacterItemDefinition's "character".
    static string TypeWord(string cosmeticClass) => Key(cosmeticClass.Replace("ItemDefinition", "").Replace("Athena", ""));
    Func<(string TemplateId, string Class, string AssetName, string? Hero, string? Icon, string DisplayName), bool>[] rules =
    [
        c => featuredKey is not null && c.Icon == featuredKey,
        c => keys.Contains(Key(c.AssetName)),
        c => keys.Select(Unpadded).Contains(Unpadded(Key(c.AssetName))),
        c => c.Hero is not null && keys.Contains(Key(c.Hero)),
        c => HeroNumber(c.Hero) is { } number && keys.Any(k => HeroNumber(k) == number),
        c => keys.Any(k => k.StartsWith(TypeWord(c.Class)) && k.Length > TypeWord(c.Class).Length
            && k[TypeWord(c.Class).Length..].Any(char.IsLetter) && Key(c.AssetName).Contains(k[TypeWord(c.Class).Length..])),
        c => keys.Contains(TypeWord(c.Class) + Key(c.DisplayName)),
    ];
    var match = rules.Select(rule => cosmeticKeys.Where(rule).ToList()).FirstOrDefault(found => found.Count == 1)?[0];
    var objectPath = $"{gamePath}.{export.Name}";
    if (match is null)
    {
        unmatchedDisplayAssets.Add(export.Name);
    }
    else if (displayAssetOwners.TryGetValue(match.Value.TemplateId, out var other))
    {
        athenaDisplayAssets.Remove(match.Value.TemplateId);
        unmatchedDisplayAssets.Add($"{export.Name} and {other} (both {match.Value.TemplateId})");
    }
    else
    {
        displayAssetOwners[match.Value.TemplateId] = export.Name;
        athenaDisplayAssets[match.Value.TemplateId] = objectPath;
    }
}
// 10.10 (CL-7955722) has no Balance/AthenaGameData: Battle Royale's game data is DefaultGameDataBR (a GameDataBR, see
// DefaultGameData above), which names no SeasonXpLevelsTable, so its season levels are its newest season's as since 1.11.
var hasAthenaGameData = provider.TryLoadPackage("FortniteGame/Content/Balance/AthenaGameData.uasset", out var athenaGameData);
if (hasAthenaGameData || provider.TryLoadPackage("FortniteGame/Content/Balance/DefaultGameDataBR.uasset", out _))
{
    var athenaData = hasAthenaGameData
        ? JsonNode.Parse(JsonConvert.SerializeObject(athenaGameData!.GetExports().First(e => e.ExportType == "AthenaGameData")))!["Properties"]
        : new JsonObject();
    // 1.11 (CL 3807424, Season 2) takes AthenaGameData's SeasonXpLevelsTable out: each season's AthenaSeasonItemDefinition
    // (Athena/Items/Seasons/AthenaSeason<n>) names its own SeasonXpCurve, so the newest season's levels are taken.
    // 2.5 (CL 3889387, still Season 2) ships AthenaSeason3 ahead of its season: it names AthenaSeason2's SeasonXpCurve and
    // BookXpCurve (Athena_Season2_XP, Athena_Season2_BP) and copies its reward schedules, with SeasonNumber 3 and the
    // BRSeason3 storefront. A season whose curves an earlier season already names is such a stand-in, not the build's
    // season, so the newest season with curves of its own is taken; earlier builds have no stand-in.
    var seasons = athenaData!["SeasonXpLevelsTable"] is not null ? [] : provider.Files.Values
        .Where(f => f.Extension == "uasset" && Regex.IsMatch(f.Path, @"^FortniteGame/(Content/Athena/Items/Seasons|Plugins/GameFeatures/BattlepassS\d+/Content/SeasonData)/AthenaSeason\d+\.uasset$", RegexOptions.IgnoreCase))
        .OrderByDescending(f => int.Parse(Regex.Match(f.Path, @"(\d+)\.uasset$").Groups[1].Value))
        .Select(f => LoadSeason(provider, f.Path))
        .Where(properties => properties?["SeasonXpCurve"] is not null)
        .ToList();
    string SeasonCurves(JsonNode season) => $"{season["SeasonXpCurve"]?["ObjectPath"]}|{season["BookXpCurve"]?["ObjectPath"]}";
    var newestSeason = seasons.Select((season, index) => (season, index))
        .Where(entry => !seasons.Skip(entry.index + 1).Any(earlier => SeasonCurves(earlier!) == SeasonCurves(entry.season!)))
        .Select(entry => entry.season)
        .FirstOrDefault();
    var seasonXpTable = athenaData["SeasonXpLevelsTable"] ?? newestSeason?["SeasonXpCurve"];
    // That season's Battle Pass (UAthenaSeasonItemDefinition): its number, level and tier counts, the storefront its
    // offers are in, the tiers' Battle Stars (BookXpCurve, FAthenaLevelUpData rows) and the reward schedules
    // (FAthenaRewardSchedule {Levels: [{Rewards: [FAthenaRewardItemReference {ItemDefinition, TemplateId, Quantity}]}]},
    // indexed by level): what each season level gives (SeasonXpScheduleFree: Battle Stars) and each tier gives the free
    // pass (BookXpScheduleFree) and the Battle Pass (BookXpSchedulePaid). Levels with nothing are left out.
    if (newestSeason is not null)
    {
        List<object> Schedule(JsonNode? schedule) => (schedule?["Levels"]?.AsArray() ?? []).Select((level, index) => (level, index))
            .Select(entry => (entry.index, rewards: (entry.level?["Rewards"]?.AsArray() ?? []).Select(reward => new SortedDictionary<string, object>(StringComparer.Ordinal)
            {
                ["templateId"] = reward!["TemplateId"]?.GetValue<string>() is { Length: > 0 } templateId ? templateId : assetTypes.TemplateId(ObjectPath(AssetPath(reward["ItemDefinition"]))),
                ["quantity"] = reward["Quantity"]?.GetValue<int>() ?? 1
            }).Where(reward => (string)reward["templateId"] is not ("" or "None")).ToList()))
            .Where(entry => entry.rewards.Count > 0)
            .Select(entry => (object)new SortedDictionary<string, object>(StringComparer.Ordinal) { ["level"] = entry.index, ["rewards"] = entry.rewards })
            .ToList();
        athenaSeason = new SortedDictionary<string, object>(StringComparer.Ordinal)
        {
            ["seasonNumber"] = newestSeason["SeasonNumber"]!.GetValue<int>(),
            ["numSeasonLevels"] = newestSeason["NumSeasonLevels"]!.GetValue<int>(),
            ["numBookLevels"] = newestSeason["NumBookLevels"]!.GetValue<int>(),
            ["storefront"] = newestSeason["SeasonStorefront"]?.GetValue<string>() ?? "",
            ["bookLevels"] = LoadRows(provider, newestSeason["BookXpCurve"]).OrderBy(r => r.Value!["Level"]!.GetValue<int>())
                .Select(r => (object)new SortedDictionary<string, object>(StringComparer.Ordinal)
                {
                    ["level"] = r.Value!["Level"]!.GetValue<int>(), ["xpToNextLevel"] = r.Value["XpToNextLevel"]!.GetValue<int>(),
                    ["xpTotal"] = r.Value["XpTotal"]!.GetValue<int>()
                }).ToList(),
            ["seasonRewards"] = Schedule(newestSeason["SeasonXpScheduleFree"]),
            ["bookFreeRewards"] = Schedule(newestSeason["BookXpScheduleFree"]),
            ["bookPaidRewards"] = Schedule(newestSeason["BookXpSchedulePaid"])
        };
        // From 3.0 (CL 3901517, Season 3) the season names its challenges: the schedules the challenges tab always shows
        // (ChallengeSchedulesAlwaysShown: Season3_Challenge_Schedule, the Battle Pass's weekly challenges), the Battle Pass's
        // own schedule when set (ChallengeSchedulePaid, unset in 3.0), what a first win in the season gives
        // (SeasonFirstWinRewards: the Paper Parasol) and the tier offer (BattlePassLevelOfferID). Only such a season takes
        // them (2.5's AthenaSeason2 has no ChallengeSchedulesAlwaysShown), so earlier seasons extract as before.
        // 12.30 (CL 12624643) turns the season's single ids into arrays, BattlePassOfferIds {89DED540..., E7200295...} and
        // BattlePassLevelOfferIDs {35005057..., 689DD769...} (UAthenaSeasonItemDefinition +0x408 / +0x418); the first of each is
        // 12.21's BattlePassOfferId / BattlePassLevelOfferID, the pass and tier offers Core sells. What the second ones were
        // (another storefront's copies?) isn't known, so Core keeps selling the first.
        static string FirstOfferId(JsonNode? ids) => ids?.AsArray().FirstOrDefault()?.GetValue<string>() ?? "";
        static string ObjectName(JsonNode reference) => reference["ObjectPath"]!.GetValue<string>().Split('/').Last().Split('.')[0].ToLowerInvariant();
        var shownSchedules = (newestSeason["ChallengeSchedulesAlwaysShown"]?.AsArray() ?? []).OfType<JsonObject>().Select(ObjectName).ToList();
        if (shownSchedules.Count > 0)
        {
            athenaSeason["challengeSchedulesAlwaysShown"] = shownSchedules;
            if (newestSeason["ChallengeSchedulePaid"] is JsonObject paidSchedule) athenaSeason["challengeSchedulePaid"] = ObjectName(paidSchedule);
            athenaSeason["firstWinRewards"] = RewardList(newestSeason["SeasonFirstWinRewards"]?["Rewards"], assetTypes);
            athenaSeason["battlePassLevelOfferId"] = newestSeason["BattlePassLevelOfferID"]?.GetValue<string>() ?? FirstOfferId(newestSeason["BattlePassLevelOfferIDs"]);
        }
        // From 5.0 (CL 4214610, Season 5): what the season gives every player (SeasonGrantsToEveryone: Season5_Free_Schedule,
        // the free weekly challenges no tier gives) and what it takes back when it ends (TokensToRemoveAtSeasonEnd: its
        // schedules, the next season's tier tokens, its tier sales), as template ids.
        if (RewardList(newestSeason["SeasonGrantsToEveryone"]?["Rewards"], assetTypes) is { Count: > 0 } everyone) athenaSeason["grantsToEveryone"] = everyone;
        var removedAtEnd = (newestSeason["TokensToRemoveAtSeasonEnd"]?.AsArray() ?? []).Select(entry => assetTypes.TemplateId(ObjectPath(AssetPath(entry))))
            .Where(templateId => templateId is not (null or "" or "None")).Cast<object>().ToList();
        if (removedAtEnd.Count > 0) athenaSeason["removedAtSeasonEnd"] = removedAtEnd;
        // What an update in the season's middle gives and takes back (MidSeasonUpdates, 15.20's AthenaSeason15 the first Core has read: the Predator's
        // schedules for the mystery ones with the Battle Pass, and the XP coins' for everyone), each with the levels it asks for.
        var midSeason = (newestSeason["MidSeasonUpdates"]?.AsArray() ?? []).OfType<JsonObject>().Select(update => (object)new SortedDictionary<string, object>(StringComparer.Ordinal)
        {
            ["seasonLevel"] = update["SeasonLevelRequirement"]?.GetValue<int>() ?? 0,
            ["bookLevel"] = update["BookLevelRequirement"]?.GetValue<int>() ?? 0,
            ["seasonPurchased"] = update["SeasonPurchasedRequirement"]?.GetValue<bool>() ?? false,
            ["grants"] = RewardList(update["Grants"]?["Rewards"], assetTypes),
            ["removals"] = (update["Removals"]?.AsArray() ?? []).Select(entry => assetTypes.TemplateId(ObjectPath(AssetPath(entry))))
                .Where(templateId => templateId is not (null or "" or "None")).Cast<object>().ToList()
        }).ToList();
        if (midSeason.Count > 0) athenaSeason["midSeasonUpdates"] = midSeason;
        // From 11.00 (CL 9603448, Chapter 2 Season 1) a season can be XP only (bXpOnlySeason): no Battle Stars, the
        // tiers on the season levels' own curve (BookXpCurve is SeasonXpCurve, Athena_Season11_XP), the levels going on
        // past NumSeasonLevels on SeasonXpOnlyExtendedCurve (FAthenaExtendedXPCurveEntry rows keyed by level: XpPerLevel
        // until UntilLevel), with rested XP (RestedXpDailyGrant, RestedXpMaxAccrue, RestedXpMultiplier) and the pass's
        // own offer id (BattlePassOfferId). The medals' punch card (Athena/Items/ChallengeBundles/DailyPunchCard, a
        // FortMedalsPunchCardItemDefinition) gives each punch's XP (PunchCardXpRewards) and rested XP (PunchCardRestXp),
        // curves keyed by the punch's number. Earlier seasons have none of these and extract as before.
        if (newestSeason["bXpOnlySeason"]?.GetValue<bool>() == true)
        {
            athenaSeason["xpOnlySeason"] = true;
            athenaSeason["extendedLevels"] = LoadRows(provider, newestSeason["SeasonXpOnlyExtendedCurve"])
                .Select(r => (level: int.Parse(r.Key), row: r.Value!)).OrderBy(r => r.level)
                .Select(r => (object)new SortedDictionary<string, object>(StringComparer.Ordinal)
                {
                    ["level"] = r.level, ["xpToNextLevel"] = r.row["XpPerLevel"]!.GetValue<int>(), ["untilLevel"] = r.row["UntilLevel"]!.GetValue<int>()
                }).ToList();
            athenaSeason["restedXp"] = new SortedDictionary<string, object>(StringComparer.Ordinal)
            {
                ["dailyGrant"] = newestSeason["RestedXpDailyGrant"]?.GetValue<int>() ?? 0,
                ["maxAccrue"] = newestSeason["RestedXpMaxAccrue"]?.GetValue<int>() ?? 0,
                ["multiplier"] = newestSeason["RestedXpMultiplier"]?.GetValue<double>() ?? 0
            };
            athenaSeason["battlePassOfferId"] = newestSeason["BattlePassOfferId"]?.GetValue<string>() ?? FirstOfferId(newestSeason["BattlePassOfferIds"]);
            if (provider.TryLoadPackage("FortniteGame/Content/Athena/Items/ChallengeBundles/DailyPunchCard.uasset", out var punchCardPackage))
            {
                var punchCard = JsonNode.Parse(JsonConvert.SerializeObject(punchCardPackage.GetExports().First(e => e.ExportType == "FortMedalsPunchCardItemDefinition")))!["Properties"]!;
                List<object> PunchCurve(JsonNode? scalable)
                {
                    var curveTable = scalable?["Curve"]?["CurveTable"];
                    var rowName = scalable?["Curve"]?["RowName"]?.GetValue<string>();
                    var scale = scalable?["Value"]?.GetValue<double>() ?? 1;
                    if (curveTable is null || rowName is null || !provider.TryLoadPackage(curveTable["ObjectPath"]!.GetValue<string>().Split('.')[0] + ".uasset", out var tablePackage)) return [];
                    var table = JsonNode.Parse(JsonConvert.SerializeObject(tablePackage.GetExports().First(e => e.ExportType == "CurveTable")))!;
                    return (table["Rows"]?[rowName]?["Keys"]?.AsArray() ?? []).Select(key => (object)new SortedDictionary<string, object>(StringComparer.Ordinal)
                    {
                        ["punch"] = (int)key!["Time"]!.GetValue<double>(), ["value"] = (int)Math.Round(key["Value"]!.GetValue<double>() * scale)
                    }).ToList();
                }
                athenaSeason["punchCard"] = new SortedDictionary<string, object>(StringComparer.Ordinal)
                {
                    ["xp"] = PunchCurve(punchCard["PunchCardXpRewards"]), ["restedXp"] = PunchCurve(punchCard["PunchCardRestXp"]),
                    // The card's size, NumPunches: not the curves' key count (12.21's have six keys for ten punches). An asset
                    // that leaves it at the class default isn't serialised with it: 10 (12.41 constructor 0x7FF7BF186FE0).
                    ["punches"] = punchCard["NumPunches"]?.GetValue<int>() ?? 10
                };
            }
            // 13.00's Quick Challenges (UFortRepeatableDailiesCardItemDefinition): how many are open at once, a refilled one's share
            // of the XP and the rested XP of a fresh one left open.
            if (newestSeason["RepeatableDailiesCard"]?["ObjectPath"]?.GetValue<string>() is { } dailiesCardPath
                && provider.TryLoadPackage(dailiesCardPath.Split('.')[0] + ".uasset", out var dailiesCardPackage))
            {
                var dailiesCard = JsonNode.Parse(JsonConvert.SerializeObject(dailiesCardPackage.GetExports().First(e => e.ExportType == "FortRepeatableDailiesCardItemDefinition")))!["Properties"]!;
                double CardValue(JsonNode? scalable)
                {
                    var value = scalable?["Value"]?.GetValue<double>() ?? 0;
                    var curveTable = scalable?["Curve"]?["CurveTable"];
                    var rowName = scalable?["Curve"]?["RowName"]?.GetValue<string>();
                    if (curveTable is null || rowName is null || !provider.TryLoadPackage(curveTable["ObjectPath"]!.GetValue<string>().Split('.')[0] + ".uasset", out var tablePackage)) return value;
                    var table = JsonNode.Parse(JsonConvert.SerializeObject(tablePackage.GetExports().First(e => e.ExportType == "CurveTable")))!;
                    return value * Math.Round(table["Rows"]?[rowName]?["Keys"]?.AsArray().FirstOrDefault()?["Value"]?.GetValue<double>() ?? 1, 4);
                }
                var repeatableDailies = new SortedDictionary<string, object>(StringComparer.Ordinal)
                {
                    ["fillCount"] = dailiesCard["FillCount"]?.GetValue<int>() ?? 0,
                    ["reducedXpReward"] = CardValue(dailiesCard["ReducedXPReward"]),
                    ["replacedRestedXp"] = (int)CardValue(dailiesCard["ReplacedRestedXpValue"])
                };
                // 13.20: a quest the card gives between two dates, whatever its weight (the fireworks of 4 July).
                if (dailiesCard["DateOverrides"]?.AsArray() is { Count: > 0 } dateOverrides)
                {
                    string Moment(JsonNode? date) => new DateTime(date!["Ticks"]!.GetValue<long>(), DateTimeKind.Utc).ToString("yyyy-MM-dd'T'HH:mm:ss'Z'");
                    repeatableDailies["dateOverrides"] = dateOverrides.Select(entry => (object)new SortedDictionary<string, object>(StringComparer.Ordinal)
                    {
                        ["quest"] = entry!["Quest"]!["AssetPathName"]!.GetValue<string>().Split('.')[^1].ToLowerInvariant(),
                        ["start"] = Moment(entry["Start"]), ["end"] = Moment(entry["End"])
                    }).ToList();
                }
                athenaSeason["repeatableDailies"] = repeatableDailies;
            }
        }
        // The seasons before it, whose definitions the build still has (6.02, CL 4461277, has AthenaSeason3 to 5 beside its
        // own AthenaSeason6): a challenge schedule such a season's rewards give that its TokensToRemoveAtSeasonEnd doesn't
        // name isn't taken when that season ends, so a player who got it still has it in this build's season. AthenaSeason5
        // gives Season5_ProgressiveA_Schedule ("Drift Challenges", a hidden reward of tier 1's Battle Pass rewards) and
        // Season5_ProgressiveB_Schedule ("Ragnarok Challenges", tier 100's), and what it takes back names neither: its
        // Season5_Free_Schedule and Season5_Paid_Schedule (the weeks and the Road Trip), its tokens and the Road Trip's
        // hidden quests. Both are CleanUpOnBundleCompletion, going once their bundle is completed. AthenaSeason3 and
        // AthenaSeason4 name every schedule they give (Season4_Challenge_Schedule, which holds Carbide's and the
        // Blockbuster bundles, and Season4_ProgressiveB_Schedule, Omega's, among them), so nothing of theirs stays.
        // Written below with the season's own schedules, each with keptPastSeason, the number of the season that gave it.
        // A season that names no TokensToRemoveAtSeasonEnd says nothing about its end and is passed over.
        IEnumerable<string> RewardIds(JsonNode? rewards) => (rewards?.AsArray() ?? []).OfType<JsonObject>()
            .Select(reward => reward["TemplateId"]?.GetValue<string>() is { Length: > 0 } templateId ? templateId : assetTypes.TemplateId(ObjectPath(AssetPath(reward["ItemDefinition"]))))
            .Where(templateId => templateId is not (null or "" or "None")).Cast<string>();
        var newestNumber = newestSeason["SeasonNumber"]!.GetValue<int>();
        foreach (var earlier in seasons.OfType<JsonNode>().Where(season => season["SeasonNumber"]?.GetValue<int>() < newestNumber).OrderBy(season => season["SeasonNumber"]!.GetValue<int>()))
        {
            if (earlier["TokensToRemoveAtSeasonEnd"] is not JsonArray taken) continue;
            var takenIds = taken.Select(entry => assetTypes.TemplateId(ObjectPath(AssetPath(entry)))).Where(templateId => templateId is not (null or "" or "None"))
                .Cast<string>().ToHashSet(StringComparer.OrdinalIgnoreCase);
            var given = new[] { "SeasonXpScheduleFree", "BookXpScheduleFree", "BookXpSchedulePaid" }
                .SelectMany(name => (earlier[name]?["Levels"]?.AsArray() ?? []).SelectMany(level => RewardIds(level?["Rewards"])))
                .Concat(RewardIds(earlier["SeasonGrantsToEveryone"]?["Rewards"]));
            foreach (var templateId in given.Where(templateId => templateId.StartsWith("ChallengeBundleSchedule:", StringComparison.OrdinalIgnoreCase) && !takenIds.Contains(templateId)))
                keptSchedules[templateId.Split(':')[1].ToLowerInvariant()] = earlier["SeasonNumber"]!.GetValue<int>();
        }
    }
    foreach (var (_, row) in LoadRows(provider, seasonXpTable).OrderBy(r => r.Value!["Level"]!.GetValue<int>()))
    {
        var level = new SortedDictionary<string, object>(StringComparer.Ordinal)
        {
            ["level"] = row!["Level"]!.GetValue<int>(),
            ["xpToNextLevel"] = row["XpToNextLevel"]!.GetValue<int>(),
            ["xpTotal"] = row["XpTotal"]!.GetValue<int>()
        };
        if (row["ChaseRewardTemplateId"]?.GetValue<string>() is { Length: > 0 } chaseReward) level["chaseReward"] = chaseReward;
        athenaLevels.Add(level);
    }
}
// The objective stat rows those quests count (the gameserver's quest manager evaluates them; Core matches a reported
// match result against AthenaRank's Athena.Rank condition and the playlist context tags).
// A row is read from the table the objective's ObjectiveStatHandle names, as the game resolves it
// (FDataTableRowHandle::GetRow): 12.00 (CL 11556442) moves most of Season 12's rows (xpcoin_*, accolade_*, the spy bases'
// visits) into AthenaCompositeObjectiveStatTable_Master, whose parents are AthenaCompositeObjectiveStatTable_A and _B.
var statTables = new Dictionary<string, SortedDictionary<string, object>>(StringComparer.OrdinalIgnoreCase)
{
    [PackageFile(JsonValue.Create("/Game/Quests/ObjectiveStatTable"))] = objectiveStats
};
if (athenaObjectiveStats.Count > 0) statTables[PackageFile(JsonValue.Create("/Game/Athena/Items/Quests/AthenaObjectiveStatTable"))] = athenaObjectiveStats;
var athenaStats = new SortedDictionary<string, object>(StringComparer.Ordinal);
foreach (var quest in athenaQuests.Values.Cast<SortedDictionary<string, object>>())
{
    foreach (var objective in (List<SortedDictionary<string, object>>)quest["objectives"])
    {
        // 13.40 (CL 14113327) has no AthenaObjectiveStatTable: every objective carries its stats itself (InlineObjectiveStats, 13.00 on), which
        // have no row name, so the objective's own name stands for it.
        if (!objective.TryGetValue("stat", out var stat))
        {
            if (!ObjectiveStatHandles.InlineOf.TryGetValue(objective, out var inline)) continue;
            objective["stat"] = objective["name"];
            athenaStats[(string)objective["name"]] = InlineStatRow(inline);
            continue;
        }
        object? row = null;
        if (ObjectiveStatHandles.TableOf.TryGetValue(objective, out var table) && provider.Files.ContainsKey(PackageFile(table)))
        {
            var file = PackageFile(table);
            if (!statTables.TryGetValue(file, out var rows)) statTables[file] = rows = ObjectiveStatRows(table);
            rows.TryGetValue((string)stat, out row);
        }
        if (row is not null || objectiveStats.TryGetValue((string)stat, out row) || athenaObjectiveStats.TryGetValue((string)stat, out row))
            athenaStats[(string)stat] = row;
    }
}
// Battle Royale's loot tables (DefaultGameData's LootTierDataTables and LootPackageDataTables under /Athena:
// AthenaLootTierData_Client, AthenaLootPackages_Client), whole, by object path, every row with every property, in the
// form UDataTable::CreateTableFromJSONString reads back: soft object paths as their path string ("None" for none), the
// rest as the asset has it. The backend serves Epic's content updates as [AssetHotfix] rows built from these
// (src/events/contentupdates.js); the hotfix replaces a table whole, so it needs all of it.
var athenaLoot = new SortedDictionary<string, object>(StringComparer.Ordinal);
static JsonNode? ImportForm(JsonNode? value) => value switch
{
    JsonObject o when o.Count == 2 && o["AssetPathName"] is not null && o["SubPathString"] is not null => JsonValue.Create(o["AssetPathName"]!.GetValue<string>()),
    JsonObject o => new JsonObject(o.Select(p => KeyValuePair.Create(p.Key, ImportForm(p.Value)))),
    JsonArray a => new JsonArray(a.Select(ImportForm).ToArray()),
    _ => value?.DeepClone()
};
foreach (var reference in (gameData["Properties"]?["LootTierDataTables"]?.AsArray() ?? []).Concat(gameData["Properties"]?["LootPackageDataTables"]?.AsArray() ?? []))
{
    var tablePath = AssetPath(reference);
    if (!tablePath.StartsWith("/Game/Items/Datatables/Athena", StringComparison.OrdinalIgnoreCase)) continue;
    var rows = LoadRows(provider, reference);
    athenaLoot[ObjectPath(tablePath)] = new JsonObject(rows.Select(r => KeyValuePair.Create(r.Key, ImportForm(r.Value))));
}
// Shooting Test #1's weapon stats (2.4 to 2.5, src/events/shootingtest.js): the table PlayerPawn_Athena's
// PrototypeShootingModelPerfectAimWhenTargetingMinSpread names (AthenaRangedWeapons_ShootingModel3), which a ranged
// weapon reads its stats from in playlist 15 while UFortGlobals' bShootingTest3Enabled is set. Whole, by object path,
// in the import form: object references (Durability's WeaponDurabilityRarity) as their object path and no reference as
// "None", which CreateTableFromJSONString reads back.
static JsonNode? ImportReference(JsonNode? value) => value switch
{
    null => JsonValue.Create("None"),
    JsonObject o when o.Count == 2 && o["ObjectName"] is not null && o["ObjectPath"] is not null =>
        JsonValue.Create(GamePath(o["ObjectPath"]!.GetValue<string>())),
    JsonObject o => new JsonObject(o.Select(p => KeyValuePair.Create(p.Key, ImportReference(p.Value)))),
    _ => ImportForm(value)
};
SortedDictionary<string, object>? shootingModel = null;
if (provider.TryLoadPackage("FortniteGame/Content/Athena/PlayerPawn_Athena.uasset", out var pawnPackage))
{
    var pawn = JsonNode.Parse(JsonConvert.SerializeObject(pawnPackage.GetExports().First(e => e.Name == "Default__PlayerPawn_Athena_C")))!;
    if (pawn["Properties"]?["PrototypeShootingModelPerfectAimWhenTargetingMinSpread"] is JsonObject reference)
    {
        var rows = LoadRows(provider, reference);
        shootingModel = new SortedDictionary<string, object>(StringComparer.Ordinal)
        {
            ["table"] = GamePath(reference["ObjectPath"]!.GetValue<string>()),
            ["rows"] = new JsonObject(rows.Select(r => KeyValuePair.Create(r.Key, ImportReference(r.Value))))
        };
    }
}
// The Creative inventory's list (DefaultGameDataBR's CreativeInventoryTable: CreativeItemDefList, FFortCreativeItemListData rows), whole, by
// object path and in the import form, for the item Update v11.11 names and its paks lack (src/events/creativeinventory.js).
SortedDictionary<string, object>? creativeInventory = null;
if (provider.TryLoadPackage("FortniteGame/Content/Balance/DefaultGameDataBR.uasset", out var gameDataBRPackage))
{
    var gameDataBR = JsonNode.Parse(JsonConvert.SerializeObject(gameDataBRPackage.GetExports().First()))!;
    if (gameDataBR["Properties"]?["CreativeInventoryTable"] is JsonObject reference && AssetPath(reference) is { Length: > 0 } listPath && listPath != "None")
    {
        creativeInventory = new SortedDictionary<string, object>(StringComparer.Ordinal)
        {
            ["table"] = ObjectPath(listPath),
            ["rows"] = new JsonObject(LoadRows(provider, reference).Select(r => KeyValuePair.Create(r.Key, ImportReference(r.Value))))
        };
    }
}
var athenaFile = new SortedDictionary<string, object>(StringComparer.Ordinal)
{
    ["cosmetics"] = athenaCosmetics, ["displayAssets"] = athenaDisplayAssets, ["quests"] = athenaQuests, ["levels"] = athenaLevels,
    ["objectiveStats"] = athenaStats
};
if (athenaSeason is not null) athenaFile["season"] = athenaSeason;
if (variantTokens.Count > 0) athenaFile["variantTokens"] = variantTokens;
// 8.50 (CL 6058028) has a schedule that names only its calendar event (Season8_ExtraCredit_Schedule, the Season 8 Overtime
// Challenges: CalendarEventName CalendarEvent_Season8_ExtraCredit, no EventName or CalendarEventTag) and leaves the flag to
// its bundle (QuestBundle_S8_ExtraCredit's CalendarEventTag, EventFlag.LTE_S8_ExtraCredit): such a schedule runs with its
// bundles' flag, written as its eventName. Earlier builds have no such schedule.
foreach (var (_, value) in challengeSchedules)
{
    var schedule = (SortedDictionary<string, object>)value;
    if (schedule.ContainsKey("eventName")) continue;
    var tags = ((List<object>)schedule["bundles"]).Select(entry => bundleEventTags.GetValueOrDefault((string)((SortedDictionary<string, object>)entry)["bundle"])).Distinct().ToList();
    if (tags.Count == 1 && tags[0] is { } tag) schedule["eventName"] = tag;
}
// The challenge schedules the season grants (its rewards and the ones it names) and their bundles: 3.0's.
if (athenaSeason is not null && athenaSeason.ContainsKey("challengeSchedulesAlwaysShown"))
{
    var granted = ((List<object>)athenaSeason["bookFreeRewards"]).Concat((List<object>)athenaSeason["bookPaidRewards"])
        .SelectMany(level => (List<SortedDictionary<string, object>>)((SortedDictionary<string, object>)level)["rewards"])
        .Select(reward => (string)reward["templateId"])
        .Where(templateId => templateId.StartsWith("ChallengeBundleSchedule:", StringComparison.OrdinalIgnoreCase))
        .Select(templateId => templateId.Split(':')[1].ToLowerInvariant())
        .Concat((List<string>)athenaSeason["challengeSchedulesAlwaysShown"])
        .Concat(athenaSeason.TryGetValue("challengeSchedulePaid", out var paid) ? [(string)paid] : Array.Empty<string>())
        // and the ones the season gives everyone (SeasonGrantsToEveryone: 11.00's Season11_Feat_BundleSchedule, which
        // nothing else names; the others it gives are in challengeSchedulesAlwaysShown too).
        .Concat((athenaSeason.TryGetValue("grantsToEveryone", out var everyone) ? (List<object>)everyone : [])
            .Select(reward => (string)((SortedDictionary<string, object>)reward)["templateId"]).Where(templateId => templateId.StartsWith("ChallengeBundleSchedule:", StringComparison.OrdinalIgnoreCase))
            .Select(templateId => templateId.Split(':')[1].ToLowerInvariant()))
        // and an update's in the season's middle (MidSeasonUpdates: 15.20's Season15_Schedule_Event_CoinCollect, which nothing else names).
        .Concat((athenaSeason.TryGetValue("midSeasonUpdates", out var updates) ? (List<object>)updates : [])
            .SelectMany(update => (List<object>)((SortedDictionary<string, object>)update)["grants"])
            .Select(reward => (string)((SortedDictionary<string, object>)reward)["templateId"]).Where(templateId => templateId.StartsWith("ChallengeBundleSchedule:", StringComparison.OrdinalIgnoreCase))
            .Select(templateId => templateId.Split(':')[1].ToLowerInvariant()))
        // and the event schedules (5.10's Schedule_Birthday2018_BR, given while its event flag runs).
        .Concat(challengeSchedules.Where(entry => ((SortedDictionary<string, object>)entry.Value).ContainsKey("eventName")).Select(entry => entry.Key))
        // and an outfit's own challenges (CategoryID "Styles": 5.30's BundleSchedule_Styles_Tomatohead and 6.02's
        // BundleSchedule_Styles_SkullTrooper, "Earn additional styles for Skull Trooper"), which the outfit's owners get.
        // 6.20 (CL-4497486) gives each its own CategoryID, "Styles_SkullTrooper" and "Styles_Tomatohead"; Season 8 the
        // tag ChallengeCategory.Style, which the seasons' progressive schedules share (kept anyway as the season's).
        .Concat(challengeSchedules.Where(entry => (string)((SortedDictionary<string, object>)entry.Value)["category"] is var category
            && (category == "Styles" || category == "ChallengeCategory.Style" || category.StartsWith("Styles_", StringComparison.Ordinal))).Select(entry => entry.Key))
        // and the earlier seasons' schedules their end doesn't take (6.01's and 6.02's files: Season 5's ProgressiveA and
        // B, Drift's and Ragnarok's), each marked with the season that gave it.
        .Concat(keptSchedules.Keys)
        .Where(challengeSchedules.ContainsKey).Distinct().ToList();
    foreach (var (id, season) in keptSchedules)
    {
        if (challengeSchedules.TryGetValue(id, out var kept)) ((SortedDictionary<string, object>)kept)["keptPastSeason"] = season;
    }
    var grantedSchedules = new SortedDictionary<string, object>(StringComparer.Ordinal);
    var bundles = new SortedDictionary<string, object>(StringComparer.Ordinal);
    foreach (var id in granted)
    {
        grantedSchedules[id] = challengeSchedules[id];
        foreach (var entry in (List<object>)((SortedDictionary<string, object>)challengeSchedules[id])["bundles"])
        {
            var bundle = (string)((SortedDictionary<string, object>)entry)["bundle"];
            if (challengeBundles.TryGetValue(bundle, out var definition)) bundles[bundle] = definition;
        }
    }
    athenaFile["challengeSchedules"] = grantedSchedules;
    athenaFile["challengeBundles"] = bundles;
}
if (rewardGraphs.Count > 0) athenaFile["rewardGraphs"] = rewardGraphs;
if (athenaLoot.Count > 0) athenaFile["loot"] = athenaLoot;
if (shootingModel is not null) athenaFile["shootingModel"] = shootingModel;
if (creativeInventory is not null) athenaFile["creativeInventory"] = creativeInventory;
if (playerPerks.Count > 0) athenaFile["playerPerks"] = playerPerks;
File.WriteAllText(Path.Combine(output, "athena.json"), JsonSerializer.Serialize(athenaFile, options) + "\n");
Console.WriteLine($"Battle Royale: {athenaCosmetics.Count} cosmetics, {athenaDisplayAssets.Count} display assets, {athenaQuests.Count} quests, {athenaLevels.Count} season levels");
if (unmatchedDisplayAssets.Count > 0) Console.WriteLine($"Display assets matched to no one cosmetic: {string.Join(", ", unmatchedDisplayAssets)}");
Console.WriteLine($"{zoneThemes.Count} zone themes, {missionGenerators.Count} mission generators, {difficulties.Count} mission difficulties");
if (missionsFromEarlier.Count > 0) Console.WriteLine($"{missionsFromEarlier.Count} of {primaryMissions.Count} primary missions' tags from the earlier build's world.json (their FortMissionInfo isn't in these paks)");
if (missionAlertsFromEarlier) Console.WriteLine($"{missionAlerts.Count} mission alerts and {missionAlertSpreads.Count} storm spreads from the earlier build's world.json (DefaultGameData names no MissionAlerts)");
Console.WriteLine($"{characters.Count} characters, {cardPacks.Count} card packs, {nodes.Count} skill tree nodes, {squads.Count} squads, {objectiveStats.Count} objective stats");
Console.WriteLine($"{quests.Count} quests, {items.Count} items and {dailyRewards.Count} daily reward schedules from {version["BranchName"]}-CL-{version["Changelist"]} into {output}");
if (unmapped.Count > 0) Console.WriteLine($"Skipped item classes with no known profile: {string.Join(", ", unmapped)}");
if (StackSizes.Curved.Count > 0) Console.WriteLine($"Stack sizes on a curve (Value kept): {string.Join(", ", StackSizes.Curved)}");
return Missing.Found.Count > 0 ? 2 : 0;

static object Quest(JsonNode p, AssetTypes assetTypes)
{
    var quest = new SortedDictionary<string, object>(StringComparer.Ordinal)
    {
        ["type"] = Enum(p["QuestType"]) ?? "Task",
        ["objectives"] = (p["Objectives"]?.AsArray() ?? []).Select(o => Objective(o!, assetTypes)).ToList()
    };
    AddItems(quest, "rewards", p["Rewards"], assetTypes);
    AddItems(quest, "hiddenRewards", p["HiddenRewards"], assetTypes);
    var selectable = (p["SelectableRewards"]?.AsArray() ?? [])
        .Select(group => Items(group!["Rewards"], assetTypes))
        .Where(group => group.Count > 0)
        .ToList();
    if (selectable.Count > 0) quest["selectableRewards"] = selectable;
    var prerequisiteQuest = p["PrerequisiteQuest"] is null ? null : AssetPath(p["PrerequisiteQuest"]);
    if (!string.IsNullOrEmpty(prerequisiteQuest) && prerequisiteQuest != "None")
        quest["prerequisiteQuest"] = AssetName(prerequisiteQuest).ToLowerInvariant();
    var tags = p["Prerequisites"]?.AsArray().Select(t => t!.GetValue<string>()).ToList();
    if (tags is { Count: > 0 }) quest["prerequisites"] = tags;
    if (p["bHidden"]?.GetValue<bool>() == true) quest["hidden"] = true;
    if (p["bDeprecated"]?.GetValue<bool>() == true) quest["deprecated"] = true;
    if (p["bExpandsStormShield"]?.GetValue<bool>() == true) quest["expandsStormShield"] = true;
    if (p["ExpirationDuration"]?.GetValue<int>() is int expiration and > 0) quest["expirationDuration"] = expiration;
    return quest;
}

// An objective's inline stats (FFortQuestObjectiveStat) as a stat row: TagConditions names each tag's container (Type) and whether it has to
// be there (Require) or must not (the without* tags). Any of several counts: the ones after the first are its alternatives.
static SortedDictionary<string, object> InlineStatRow(JsonArray inline)
{
    var rows = inline.Select(stat =>
    {
        string Tags(string container, bool require) => string.Join(",", (stat!["TagConditions"]?.AsArray() ?? [])
            .Where(entry => (Enum(entry!["Type"]) ?? "Target") == container && (entry["Require"]?.GetValue<bool>() ?? false) == require)
            .Select(entry => entry!["Tag"]?["TagName"]?.GetValue<string>() ?? "").Where(tag => tag is not ("" or "None")));
        var row = new SortedDictionary<string, object>(StringComparer.Ordinal)
        {
            ["type"] = Enum(stat!["Type"]) ?? "",
            ["targetTags"] = Tags("Target", true),
            ["condition"] = stat["Condition"]?.GetValue<string>() ?? "",
            ["templateId"] = string.Join(",", (stat["TemplateIds"]?.AsArray() ?? []).Select(id => id!.GetValue<string>()))
        };
        foreach (var (key, container, require) in new[] { ("sourceTags", "Source", true), ("contextTags", "Context", true),
            ("withoutTargetTags", "Target", false), ("withoutSourceTags", "Source", false), ("withoutContextTags", "Context", false) })
            if (Tags(container, require) is { Length: > 0 } tags) row[key] = tags;
        return row;
    }).ToList();
    if (rows.Count > 1) rows[0]["alternatives"] = rows.Skip(1).ToList();
    return rows[0];
}

// Objectives advance on an item event (e.g. Acquire HomebaseNode:x, OpenCardPack CardPack:y) or a stat row.
static SortedDictionary<string, object> Objective(JsonNode o, AssetTypes assetTypes)
{
    var objective = new SortedDictionary<string, object>(StringComparer.Ordinal)
    {
        ["name"] = o["BackendName"]!.GetValue<string>().ToLowerInvariant(),
        ["count"] = o["Count"]?.GetValue<int>() ?? 1
    };
    var itemEvent = Enum(o["ItemEvent"]);
    if (itemEvent is not (null or "Max_None"))
    {
        objective["itemEvent"] = itemEvent;
        var templateOverride = o["ItemTemplateIdOverride"]?.GetValue<string>() ?? "";
        var reference = o["ItemReference"] is null ? "" : AssetPath(o["ItemReference"]);
        if (templateOverride != "") objective["item"] = templateOverride;
        else if (reference is not ("" or "None")) objective["item"] = assetTypes.TemplateId(reference);
    }
    var stat = o["ObjectiveStatHandle"]?["RowName"]?.GetValue<string>();
    if (stat is not (null or "None"))
    {
        objective["stat"] = stat.ToLowerInvariant();
        if (o["ObjectiveStatHandle"]!["DataTable"] is JsonObject { } table && table["ObjectPath"] is not null) ObjectiveStatHandles.TableOf[objective] = table.DeepClone();
    }
    else if (o["InlineObjectiveStats"] is JsonArray { Count: > 0 } inline) ObjectiveStatHandles.InlineOf[objective] = inline.DeepClone().AsArray();
    if (o["bRequirePrimaryMissionCompletion"]?.GetValue<bool>() == true) objective["requirePrimaryMissionCompletion"] = true;
    return objective;
}

// An object reference's "FortniteGame/Content/Dir/Name.0" as the soft path "/Game/Dir/Name.Name".
static string GamePath(string objectPath)
{
    var package = objectPath.Split('.')[0];
    package = ContentPaths.ToGame(package);
    return $"{package}.{package.Split('/').Last()}";
}

// Soft paths come as "/Game/Dir/Name.Name" or just "/Game/Dir/Name".
static string AssetName(string path) => path.Split('/').Last().Split('.').Last();

// A variant gameplay tag below its prefix (Cosmetics.Variant.Property.Stage1 -> Stage1, Cosmetics.Variant.Property.Color.Brazil
// -> Color.Brazil: the soccer outfits' jersey colours), as the athena profile names variants; the client puts the prefix back.
static string VariantTagName(JsonNode? tag)
{
    var name = tag?["TagName"]?.GetValue<string>() ?? "None";
    foreach (var prefix in new[] { "Cosmetics.Variant.Property.", "Cosmetics.Variant.Channel." })
        if (name.StartsWith(prefix, StringComparison.Ordinal) && name.Length > prefix.Length) return name[prefix.Length..];
    return name.Split('.').Last();
}

static List<string> Strings(JsonNode? values) => (values as JsonArray)?.Select(v => v!.GetValue<string>()).ToList() ?? [];

static string PackageFile(JsonNode? reference)
{
    var path = reference switch
    {
        JsonObject o when o["ObjectPath"] is not null => o["ObjectPath"]!.GetValue<string>(),
        JsonObject o => o["AssetPathName"]!.GetValue<string>(),
        _ => reference!.GetValue<string>()
    };
    path = path.Split('.')[0];
    return ContentPaths.ToFile(path) + ".uasset";
}

// The Backpack-type parts (EFortCustomPartType::Backpack) of a hero's specializations, as lower-case part names.
static List<string> BuiltInBackpackParts(DefaultFileProvider provider, JsonNode heroReference)
{
    var parts = new SortedSet<string>(StringComparer.Ordinal);
    JsonNode? Properties(JsonNode? reference)
    {
        if (reference is null || !provider.TryLoadPackage(PackageFile(reference), out var package)) return null;
        // The asset itself, not its subobjects (a backpack part's CustomCharacterBackpackData comes first).
        var name = AssetName(PackageFile(reference)[..^".uasset".Length]);
        var export = package.GetExports().FirstOrDefault(e => e.Name.Equals(name, StringComparison.OrdinalIgnoreCase));
        return export is null ? null : JsonNode.Parse(JsonConvert.SerializeObject(export))!["Properties"];
    }
    foreach (var specialization in (Properties(heroReference)?["Specializations"] as JsonArray) ?? [])
    {
        foreach (var part in (Properties(specialization)?["CharacterParts"] as JsonArray) ?? [])
        {
            if (part is null || Enum(Properties(part)?["CharacterPartType"]) != "Backpack") continue;
            parts.Add(AssetName(PackageFile(part)[..^".uasset".Length]).ToLowerInvariant());
        }
    }
    return [.. parts];
}

static JsonNode LoadExport(DefaultFileProvider provider, JsonNode? reference, string type)
{
    if (!Missing.Present(provider, reference, type)) return new JsonObject { ["Properties"] = new JsonObject() };
    var file = PackageFile(reference);
    if (!provider.TryLoadPackage(file, out var package)) throw new InvalidOperationException($"{file} not found");
    return JsonNode.Parse(JsonConvert.SerializeObject(package.GetExports().First(e => e.ExportType == type)))!;
}

// 16.20 (CL 15987165) moves a season's Battle Pass to an object of its own in the package, UAthenaSeasonItemData_Level (AdditionalSeasonData), with BattlePass in
// its members' names for Book. Here both are one again, under the old names.
static JsonNode? LoadSeason(DefaultFileProvider provider, string path)
{
    var season = LoadExport(provider, path, "AthenaSeasonItemDefinition")["Properties"];
    if (season?["AdditionalSeasonData"] is null || season["BookXpCurve"] is not null || !provider.TryLoadPackage(path, out var package)) return season;
    if (package.GetExports().FirstOrDefault(e => e.ExportType == "AthenaSeasonItemData_Level") is not { } export) return season;
    var book = JsonNode.Parse(JsonConvert.SerializeObject(export))!["Properties"]!;
    foreach (var (name, old) in new[] { ("BattlePassXpCurve", "BookXpCurve"), ("NumBattlePassLevels", "NumBookLevels"), ("BattlePassXpScheduleFree", "BookXpScheduleFree"),
        ("BattlePassXpSchedulePaid", "BookXpSchedulePaid"), ("AdditionalBattlePassSchedule", "AdditionalBookSchedule"), ("NumAdditionalBattlePassLevels", "NumAdditionalBookLevels") })
        season[old] = book[name]?.DeepClone();
    return season;
}

static JsonObject LoadRows(DefaultFileProvider provider, JsonNode? reference)
{
    if (!Missing.Present(provider, reference, "DataTable")) return new JsonObject();
    var file = PackageFile(reference);
    if (!provider.TryLoadPackage(file, out var package)) throw new InvalidOperationException($"{file} not found");
    var table = package.GetExports().First(e => e.ExportType.EndsWith("DataTable"));
    return JsonNode.Parse(JsonConvert.SerializeObject(table))!["Rows"]!.AsObject();
}

// A quest's rows of its RewardsTable (5.0's Quests/QuestRewards: FortQuestRewardTableRow {QuestTemplateId, TemplateId,
// Quantity, Hidden, Selectable}), in row order: a Hidden row is a hidden reward, a Selectable row one choice of its own
// (the quest's SelectableRewards), any other a reward. Builds before 5.0 name no RewardsTable. From 11.10 (CL 9901083) a
// Battle Royale mission names one of two one-row tables for every quest (QuestTemplateId "*"): Athena/Items/Quests/
// AthenaChallengeRewardS11Std (52,000 season XP) and AthenaChallengeRewardS11Low (14,000).
static void AddTableRewards(SortedDictionary<string, object> quest, DefaultFileProvider provider, JsonNode properties, string questName,
    Dictionary<string, JsonObject> tables, bool nextStage = false)
{
    if (properties["RewardsTable"] is not JsonObject reference || reference["ObjectPath"] is null) return;
    var key = PackageFile(reference);
    if (!tables.TryGetValue(key, out var rows)) tables[key] = rows = LoadRows(provider, reference);
    var templateId = "Quest:" + questName;
    var rewards = new List<SortedDictionary<string, object>>();
    var hidden = new List<SortedDictionary<string, object>>();
    var selectable = new List<List<SortedDictionary<string, object>>>();
    foreach (var (_, row) in rows.OrderBy(r => r.Key, StringComparer.Ordinal))
    {
        var forQuest = row?["QuestTemplateId"]?.GetValue<string>();
        if (forQuest != "*" && !string.Equals(forQuest, templateId, StringComparison.OrdinalIgnoreCase)) continue;
        var reward = new SortedDictionary<string, object>
        {
            ["templateId"] = row!["TemplateId"]!.GetValue<string>(),
            ["quantity"] = row["Quantity"]?.GetValue<int>() ?? 1
        };
        if (row["Selectable"]?.GetValue<bool>() == true) selectable.Add([reward]);
        else if (row["Hidden"]?.GetValue<bool>() == true) hidden.Add(reward);
        else rewards.Add(reward);
    }
    // The quest's own Rewards stand beside its table's: 14.40's quest_s14_fortnightmares_q02, _q05 and _q08 name an item and a table of XP (🟡 both
    // paid, as nothing else gives the items). Left out: a reward that is a quest (AthenaQuest_CB_Wood_1's follow-up, 13.20 on) but Season 15's
    // next stages (nextStage: Quest_S15_W1_VR_Q01 gives Q02, which nothing else gives), an item the
    // table has too, and the five Battle Stars some templates still carry (quest_s12_daily_*), which no season from 11 on has.
    if (rewards.Count > 0)
        quest["rewards"] = (quest.TryGetValue("rewards", out var own) ? ((System.Collections.IEnumerable)own).Cast<SortedDictionary<string, object>>() : [])
            .Where(reward => (nextStage || !((string)reward["templateId"]).StartsWith("Quest:", StringComparison.OrdinalIgnoreCase))
                && !string.Equals((string)reward["templateId"], "AccountResource:athenabattlestar", StringComparison.OrdinalIgnoreCase)
                && !rewards.Any(other => string.Equals((string)other["templateId"], (string)reward["templateId"], StringComparison.OrdinalIgnoreCase)))
            .Concat(rewards).ToList();
    if (hidden.Count > 0) quest["hiddenRewards"] = hidden;
    if (selectable.Count > 0) quest["selectableRewards"] = selectable;
}

static void AddItems(IDictionary<string, object> target, string key, JsonNode? items, AssetTypes assetTypes)
{
    var list = Items(items, assetTypes);
    if (list.Count > 0) target[key] = list;
}

// FAthenaRewardItemReference {ItemDefinition, TemplateId, Quantity} as {templateId, quantity}: the TemplateId when set,
// else the item definition's.
// giftBoxes: a reward naming a gift box (FAthenaRewardItemReference's GiftBoxToUse, a challenge bundle's completion
// rewards) also carries its template id, GiftBox:<the definition's name>, as giftBox.
// A reward's or a bundle quest's gift box: GiftBoxToUse on the reward itself through 7.40 (CL 5046157), inside its
// RewardGiftBox (FAthenaRewardItemGiftBox {GiftBoxToUse, GiftBoxFormatData}) from 8.00 (CL 5203069). Read only from the
// first, 8.00 to 12.10's bundles lost their boxes (12.00's QuestBundle_S12_Donut_W1 gives its Deadpool banner in GB_Generic,
// Core-Backend #511).
static JsonNode? GiftBoxToUse(JsonNode? reward) => reward?["GiftBoxToUse"] ?? reward?["RewardGiftBox"]?["GiftBoxToUse"];

static List<object> RewardList(JsonNode? rewards, AssetTypes assetTypes, bool giftBoxes = false) => (rewards?.AsArray() ?? [])
    .Select(reward =>
    {
        var entry = new SortedDictionary<string, object>(StringComparer.Ordinal)
        {
            ["templateId"] = reward!["TemplateId"]?.GetValue<string>() is { Length: > 0 } templateId ? templateId : assetTypes.TemplateId(ObjectPath(AssetPath(reward["ItemDefinition"]))),
            ["quantity"] = reward["Quantity"]?.GetValue<int>() ?? 1
        };
        if (giftBoxes && GiftBoxToUse(reward) is { } box && AssetName(AssetPath(box)) is { Length: > 0 } giftBox and not "None") entry["giftBox"] = $"GiftBox:{giftBox.ToLowerInvariant()}";
        return entry;
    }).Where(reward => (string)reward["templateId"] is not ("" or "None")).Cast<object>().ToList();

static List<SortedDictionary<string, object>> Items(JsonNode? items, AssetTypes assetTypes) =>
    (items?.AsArray() ?? []).Select(i => new SortedDictionary<string, object>
    {
        ["templateId"] = i!["TemplateId"]?.GetValue<string>() ?? ItemAndCountTemplateId(i, assetTypes),
        ["quantity"] = i["Quantity"]?.GetValue<int>() ?? 1
    }).Where(i => (string)i["templateId"] != "None").ToList();

// FItemAndCount's item: its ItemDefinition's template id; from 5.30 (CL 4305896) the struct names it by primary asset id
// instead (ItemPrimaryAssetId {PrimaryAssetType {Name}, PrimaryAssetName}: Token:HomebasePoints, the skill tree's costs),
// written as the template id the item's definition gives ("Token:homebasepoints"); "None" when it names neither.
static string ItemAndCountTemplateId(JsonNode item, AssetTypes assetTypes)
{
    if (item["ItemDefinition"] is { } definition) return assetTypes.TemplateId(AssetPath(definition));
    var id = item["ItemPrimaryAssetId"];
    var type = id?["PrimaryAssetType"]?["Name"]?.GetValue<string>();
    var name = id?["PrimaryAssetName"]?.GetValue<string>();
    return type is null or "None" || name is null or "None" ? "None" : $"{type}:{name.ToLowerInvariant()}";
}

static string? Enum(JsonNode? value)
{
    var text = value?.GetValue<string>();
    var name = text?.Split("::").Last();
    return text is not null && text.StartsWith("EFortRarity::") && name is not null ? RarityNames.Earlier(name) : name;
}


// A soft object path as the game writes it, "/Game/Path/Asset.Asset" (some references come back without the object name).
static string ObjectPath(string path) => path.Contains('.') ? path : $"{path}.{path.Split('/').Last()}";

static string AssetPath(JsonNode? value) =>
    value is JsonObject path ? path["AssetPathName"]!.GetValue<string>() : value!.GetValue<string>();

// Parents from the SDK dump; constructor MaxStackSize defaults read from each class's native constructor.
// The table each objective's ObjectiveStatHandle names, by the objective written (reference keys), for the athena stat rows.
static class StackSizes
{
    public static readonly List<string> Curved = [];
}

static class ObjectiveStatHandles
{
    public static readonly Dictionary<SortedDictionary<string, object>, JsonNode> TableOf = new(ReferenceEqualityComparer.Instance);
    // The stats written into the objective itself instead (FFortQuestObjectiveStat).
    public static readonly Dictionary<SortedDictionary<string, object>, JsonArray> InlineOf = new(ReferenceEqualityComparer.Instance);
}

static class ItemClasses
{
    // Battle Royale's cosmetics (1.8's EAthenaCustomizationCategory slots, besides medals): only athena.json has them.
    public static readonly HashSet<string> AthenaCosmetics =
    [
        "AthenaCharacterItemDefinition", "AthenaHatItemDefinition", "AthenaBackpackItemDefinition", "AthenaPickaxeItemDefinition",
        "AthenaGliderItemDefinition", "AthenaLoadingScreenItemDefinition", "AthenaBattleBusItemDefinition", "AthenaDanceItemDefinition",
        "AthenaConsumableEmoteItemDefinition", "AthenaVictoryPoseItemDefinition",
        // 1.11's emoticons (Athena/Items/Cosmetics/Dances/Emoji, UAthenaEmojiItemDefinition: UAthenaDanceItemDefinition),
        // AthenaDance items that go in the emote slots.
        "AthenaEmojiItemDefinition",
        // 3.0's (CL 3901517) contrails (Athena/Items/Cosmetics/Contrails, EAthenaCustomizationCategory::SkyDiveContrail),
        // which its Battle Pass gives.
        "AthenaSkyDiveContrailItemDefinition",
        // 4.0's (CL 4039451) sprays (Athena/Items/Cosmetics/Sprays, UAthenaSprayItemDefinition: UAthenaDanceItemDefinition,
        // AthenaDance:SPID_*), which its Battle Pass gives and the emote slots hold ("INTRODUCING SPRAYS").
        "AthenaSprayItemDefinition",
        // 5.0's (CL 4214610) toys (Athena/Items/Cosmetics/Toys, UAthenaToyItemDefinition, Cosmetics.EmoteType.Toy,
        // AthenaDance:TOY_*: the Basketball, Golf Ball and Beach Ball and their Elite ones), which its Battle Pass gives and
        // the emote slots hold.
        "AthenaToyItemDefinition",
        // 6.00's (CL 4402180, Season 6) pets (Athena/Items/Cosmetics/PetCarriers, UAthenaPetCarrierItemDefinition:
        // UAthenaBackpackItemDefinition, a back bling carrying its DefaultPet, Athena/Items/Cosmetics/Pets' PetID_*), which its
        // Battle Pass gives and the back bling slot holds ("Pets are now available in-game!"), and its lobby music
        // (Athena/Items/Cosmetics/MusicPacks, UAthenaMusicPackItemDefinition, EAthenaCustomizationCategory::MusicPack: "Players will
        // now have an option in the Locker to select their preferred music choice").
        "AthenaPetCarrierItemDefinition", "AthenaMusicPackItemDefinition",
        // 7.00's (CL 4629139, Season 7) wraps (Athena/Items/Cosmetics/ItemWraps, UAthenaItemWrapDefinition,
        // AthenaItemWrap:Wrap_*: an ItemWrapMaterial for weapons and vehicles), which its Battle Pass gives ("Wraps... can be
        // applied to weapons and vehicles") and the locker's wrap slots hold (EAthenaCustomizationCategory::ItemWrap).
        "AthenaItemWrapDefinition"
    ];

    private static readonly Dictionary<string, string> Parents = new()
    {
        ["FortAccountItemDefinition"] = "FortItemDefinition",
        ["FortWorldItemDefinition"] = "FortItemDefinition",
        ["FortAccountBuffItemDefinition"] = "FortAccountItemDefinition",
        ["FortAlterableItemDefinition"] = "FortAccountItemDefinition",
        ["FortAlterationItemDefinition"] = "FortAccountItemDefinition",
        ["FortCardPackItemDefinition"] = "FortAccountItemDefinition",
        ["FortCharacterCosmeticItemDefinition"] = "FortAccountItemDefinition",
        ["FortCharacterType"] = "FortAccountItemDefinition",
        ["FortCloudSaveItemDefinition"] = "FortAccountItemDefinition",
        ["FortCodeTokenItemDefinition"] = "FortAccountItemDefinition",
        ["FortCollectedResourceItemDefinition"] = "FortAccountItemDefinition",
        ["FortConsumableAccountItemDefinition"] = "FortAccountItemDefinition",
        ["FortConversionControlItemDefinition"] = "FortAccountItemDefinition",
        ["FortCurrencyItemDefinition"] = "FortAccountItemDefinition",
        ["FortExpeditionItemDefinition"] = "FortAccountItemDefinition",
        ["FortGameplayModifierItemDefinition"] = "FortAccountItemDefinition",
        ["FortHomebaseBannerColorItemDefinition"] = "FortAccountItemDefinition",
        ["FortHomebaseBannerIconItemDefinition"] = "FortAccountItemDefinition",
        ["FortHomebaseNodeItemDefinition"] = "FortAccountItemDefinition",
        // 6.30's (CL 4573096) FORT stats (Stat:fortitude...: the account levels' and the Research page's rewards) and
        // Save the World hero loadouts (CampaignHeroLoadout:, Items/Loadouts).
        ["FortStatItemDefinition"] = "FortAccountItemDefinition",
        ["FortCampaignHeroLoadoutItemDefinition"] = "FortAccountItemDefinition",
        // 8.00's (CL 5203069) team perks (TeamPerk:tpid_..., Abilities/Player/Perks/Leader).
        ["FortTeamPerkItemDefinition"] = "FortAccountItemDefinition",
        ["FortPersistentResourceItemDefinition"] = "FortAccountItemDefinition",
        ["FortQuestItemDefinition"] = "FortAccountItemDefinition",
        ["FortQuotaItemDefinition"] = "FortAccountItemDefinition",
        ["FortTokenType"] = "FortAccountItemDefinition",
        // 3.0's (CL 3901517) Hoverboard, PersonalVehicle:VID_Hoverboard (the Hoverboard questline's reward).
        ["FortPersonalVehicleItemDefinition"] = "FortAccountItemDefinition",
        ["FortAccountBuffCreditItemDefinition"] = "FortConsumableAccountItemDefinition",
        ["FortSchematicItemDefinition"] = "FortAlterableItemDefinition",
        ["FortWorkerType"] = "FortCharacterType",
        ["FortDefenderItemDefinition"] = "FortCharacterType",
        ["FortHeroType"] = "FortWorkerType",
        ["FortDailyRewardScheduleTokenDefinition"] = "FortTokenType",
        ["FortOutpostItemDefinition"] = "FortCloudSaveItemDefinition",
        ["FortDeployableBaseCloudSaveItemDefinition"] = "FortCloudSaveItemDefinition",
        ["FortAmmoItemDefinition"] = "FortWorldItemDefinition",
        ["FortBackpackItemDefinition"] = "FortWorldItemDefinition",
        ["FortBadgeItemDefinition"] = "FortWorldItemDefinition",
        ["FortConsumableItemDefinition"] = "FortWorldItemDefinition",
        ["FortEmoteItemDefinition"] = "FortWorldItemDefinition",
        ["FortGadgetItemDefinition"] = "FortWorldItemDefinition",
        ["FortItemCacheItemDefinition"] = "FortWorldItemDefinition",
        ["FortIngredientItemDefinition"] = "FortWorldItemDefinition",
        ["FortMissionItemDefinition"] = "FortWorldItemDefinition",
        ["FortNeverPersistItemDefinition"] = "FortWorldItemDefinition",
        ["FortResourceItemDefinition"] = "FortWorldItemDefinition",
        ["FortWeaponItemDefinition"] = "FortWorldItemDefinition",
        ["FortBuildingItemDefinition"] = "FortWeaponItemDefinition",
        ["FortDecoItemDefinition"] = "FortWeaponItemDefinition",
        ["FortEditToolItemDefinition"] = "FortWeaponItemDefinition",
        ["FortWeaponMeleeItemDefinition"] = "FortWeaponItemDefinition",
        ["FortWeaponRangedItemDefinition"] = "FortWeaponItemDefinition",
        ["FortTrapItemDefinition"] = "FortDecoItemDefinition",
        ["FortFOBCoreDecoItemDefinition"] = "FortDecoItemDefinition"
    };

    private static readonly Dictionary<string, int> ConstructorMaxStackSize = new()
    {
        ["FortItemDefinition"] = 1,
        ["FortAccountBuffCreditItemDefinition"] = -1,
        ["FortAmmoItemDefinition"] = int.MaxValue,
        ["FortBadgeItemDefinition"] = 25,
        ["FortCodeTokenItemDefinition"] = 1000,
        ["FortConsumableAccountItemDefinition"] = -1,
        ["FortConsumableItemDefinition"] = 999,
        ["FortCurrencyItemDefinition"] = -1,
        ["FortDecoItemDefinition"] = 999,
        ["FortGadgetItemDefinition"] = 999,
        ["FortIngredientItemDefinition"] = 999,
        ["FortNeverPersistItemDefinition"] = int.MaxValue,
        ["FortPersistentResourceItemDefinition"] = -1,
        ["FortResourceItemDefinition"] = int.MaxValue,
        // 6.30's (CL-4573096) FORT stats: one stack each, its quantity the stat (🟡 not read from the constructor: Epic's
        // campaign profiles hold one Stat:fortitude item whose quantity is the sum of the rewards, e.g. 540).
        ["FortStatItemDefinition"] = -1
    };

    // bHasDisintegrationValue / bUsesCraftingRecipeToGetDisintegrationValue as each class's constructor sets them: consumables
    // (sub_5A47F0), ingredients (sub_5A5BA0) and resources (sub_5DAD30) are valued from the fabricator table; weapons
    // (sub_8226F0), ammo (sub_822390) and traps (sub_5DB140) from their recipe; deco (sub_5A49C0) and building pieces
    // (sub_5A4190) clear the first again.
    private static readonly Dictionary<string, bool> ConstructorHasDisintegrationValue = new()
    {
        ["FortWorldItemDefinition"] = false,
        ["FortConsumableItemDefinition"] = true,
        ["FortIngredientItemDefinition"] = true,
        ["FortResourceItemDefinition"] = true,
        ["FortWeaponItemDefinition"] = true,
        ["FortAmmoItemDefinition"] = true,
        ["FortDecoItemDefinition"] = false,
        ["FortBuildingItemDefinition"] = false,
        ["FortTrapItemDefinition"] = true
    };

    private static readonly Dictionary<string, bool> ConstructorUsesCraftingRecipe = new()
    {
        ["FortWorldItemDefinition"] = false,
        ["FortWeaponItemDefinition"] = true,
        ["FortAmmoItemDefinition"] = true,
        ["FortTrapItemDefinition"] = true
    };

    public static bool HasDisintegrationValue(string itemClass) =>
        Lineage(itemClass).Where(ConstructorHasDisintegrationValue.ContainsKey).Select(c => ConstructorHasDisintegrationValue[c]).FirstOrDefault();

    // bNeverPersisted (+0xF4 bit 1, setter thunk 0xA3F760) as the class constructors set it: UFortItemDefinition 0x5A5D60
    // clears it; NeverPersist 0x5DAA90, Backpack 0x5A3FC0 and Emote 0x5A4E60 set it.
    private static readonly Dictionary<string, bool> ConstructorNeverPersisted = new()
    {
        ["FortItemDefinition"] = false,
        ["FortNeverPersistItemDefinition"] = true,
        ["FortBackpackItemDefinition"] = true,
        ["FortEmoteItemDefinition"] = true
    };

    // bInventorySizeLimited (+0x141, UFortItemDefinition::IsInventorySizeLimited 0xA02A10) as the class constructors set
    // it: what counts toward the vault (account items) and backpack (world items) limits.
    private static readonly Dictionary<string, bool> ConstructorInventorySizeLimited = new()
    {
        ["FortItemDefinition"] = false,             // 0x5A5D60
        ["FortWorldItemDefinition"] = true,         // 0x5DB330
        ["FortAlterationItemDefinition"] = true,    // 0x5A3E80
        ["FortSchematicItemDefinition"] = true,     // 0x5DAE20
        ["FortDefenderItemDefinition"] = true,      // 0x5A4C90
        ["FortWorkerType"] = true,                  // 0x5A62C0
        ["FortHeroType"] = true,                    // 0x5A53F0
        ["FortWeaponItemDefinition"] = true,        // 0x8226F0
        ["FortTrapItemDefinition"] = true,          // 0x5DB140
        ["FortConsumableItemDefinition"] = true,    // 0x5A47F0
        ["FortIngredientItemDefinition"] = true,    // 0x5A5BA0
        ["FortMissionItemDefinition"] = true,       // 0x5DAA30
        ["FortNeverPersistItemDefinition"] = false, // 0x5DAA90
        ["FortResourceItemDefinition"] = false,     // 0x5DAD30
        ["FortAmmoItemDefinition"] = false,         // 0x822390
        ["FortBadgeItemDefinition"] = false,        // 0x5A40B0
        ["FortBuildingItemDefinition"] = false,     // 0x5A4190
        ["FortEditToolItemDefinition"] = false      // 0x5A4E10
    };

    public static bool InventorySizeLimitedByDefault(string itemClass) =>
        Lineage(itemClass).Where(ConstructorInventorySizeLimited.ContainsKey).Select(c => ConstructorInventorySizeLimited[c]).First();

    public static bool NeverPersistedByDefault(string itemClass) =>
        Lineage(itemClass).Where(ConstructorNeverPersisted.ContainsKey).Select(c => ConstructorNeverPersisted[c]).First();

    public static bool UsesCraftingRecipeForDisintegration(string itemClass) =>
        Lineage(itemClass).Where(ConstructorUsesCraftingRecipe.ContainsKey).Select(c => ConstructorUsesCraftingRecipe[c]).FirstOrDefault();

    public static IEnumerable<string> Lineage(string itemClass)
    {
        for (var current = itemClass; current is not null; current = Parents.GetValueOrDefault(current))
            yield return current;
    }

    // Outposts and deployable bases (cloud save items) are account items up to 1.2: CreateOrUpgradeOutpostItem,
    // UpdateOutpostCore and CreateDeployableBaseItem are UFortMcpProfileAccount commands, and the client reads the
    // outpost core's level from the account profile. 1.7.2 (CL 3700114) moved them to a profile of their own: those
    // commands are UFortMcpProfileMetadata's, and the cloud save items' MCP template (sub_685410) names
    // static_profile_type "metadata" where the other account items' (sub_653990) name "profile". Only the client
    // shows which builds have it, so the changelist decides.
    public const int FirstMetadataProfileChangelist = 3700114;

    public static string? ProfileType(string itemClass, int changelist)
    {
        var lineage = Lineage(itemClass).ToList();
        if (lineage.Contains("FortCloudSaveItemDefinition") && changelist >= FirstMetadataProfileChangelist) return "metadata";
        if (lineage.Contains("FortAccountItemDefinition")) return "profile";
        if (lineage.Contains("FortWorldItemDefinition")) return "theater";
        return null;
    }

    public static int DefaultMaxStackSize(string itemClass) =>
        Lineage(itemClass).Where(ConstructorMaxStackSize.ContainsKey).Select(c => ConstructorMaxStackSize[c]).First();
}

// The game's paths ("/Game/Dir/Name", and "/BattlepassS15/Dir/Name" for a game feature plugin's) and the files they are.
static class ContentPaths
{
    const string Game = "FortniteGame/Content/", Features = "FortniteGame/Plugins/GameFeatures/";
    // 15.30 (CL 15341163) moves Save the World's content out of the game's folder into a game feature plugin of its own, each package under
    // its old path there ("/Game/Quests/..." is "/SaveTheWorld/Quests/..."). A few tables stayed (Quests/ObjectiveStatTable), so both are read.
    const string SaveTheWorldGame = "/SaveTheWorld/", SaveTheWorld = Features + "SaveTheWorld/Content/";
    public static Func<string, bool> Exists = _ => false;

    // A file of the game's content under a folder, wherever the build keeps Save the World's.
    public static bool IsContent(string file, string folder) =>
        file.StartsWith(Game + folder, StringComparison.OrdinalIgnoreCase) || file.StartsWith(SaveTheWorld + folder, StringComparison.OrdinalIgnoreCase);
    // The path a package of the plugin had before 15.30.
    public static string BeforePlugin(string path) =>
        path.StartsWith(SaveTheWorldGame, StringComparison.OrdinalIgnoreCase) ? "/Game/" + path[SaveTheWorldGame.Length..] : path;
    public static string OldNames(string json) => json.Replace($"\"{SaveTheWorldGame}", "\"/Game/");
    public static List<string> Moved(IEnumerable<string> files, params string[] folders) =>
        files.Where(file => folders.Any(folder => file.StartsWith(SaveTheWorld + folder, StringComparison.OrdinalIgnoreCase)))
            .Select(file => "/Game/" + file[SaveTheWorld.Length..]).Where(path => !Exists(ToFile(path).Replace(SaveTheWorld, Game, StringComparison.OrdinalIgnoreCase) + ".uasset"))
            .Distinct(StringComparer.OrdinalIgnoreCase).OrderBy(path => path, StringComparer.Ordinal).ToList();
    // An export's json with its references into the plugin as files, as the ones into /Game are.
    public static string PluginFiles(string json) => json.Replace($"\"ObjectPath\":\"{SaveTheWorldGame}", $"\"ObjectPath\":\"{SaveTheWorld}");

    public static string ToGame(string file)
    {
        if (file.StartsWith(Game, StringComparison.OrdinalIgnoreCase)) return "/Game/" + file[Game.Length..];
        var feature = Regex.Match(file, $"^{Features}([^/]+)/Content/(.*)$", RegexOptions.IgnoreCase);
        return feature.Success ? $"/{feature.Groups[1].Value}/{feature.Groups[2].Value}" : file;
    }

    public static string ToFile(string path)
    {
        if (path.StartsWith("/Game/", StringComparison.OrdinalIgnoreCase))
        {
            var (inGame, inPlugin) = (Game + path["/Game/".Length..], SaveTheWorld + path["/Game/".Length..]);
            return !Exists(inGame.Split('.')[0] + ".uasset") && Exists(inPlugin.Split('.')[0] + ".uasset") ? inPlugin : inGame;
        }
        var feature = Regex.Match(path, "^/(?!Script/|Engine/)([^/]+)/(.*)$", RegexOptions.IgnoreCase);
        return feature.Success ? $"{Features}{feature.Groups[1].Value}/Content/{feature.Groups[2].Value}" : path;
    }

    // The season's plugin, whose quests, bundles, schedules and tokens are the season's own. 15.00's bounties have a plugin
    // of their own (Bounties), with the quests a match gives the hunter, the target and the target's squad.
    // 16.30 (CL 16163563): the Feats, their bundle and token moved from BattlepassS16 to BattlePassPermanentQuests.
    public static bool IsSeasonFeature(string file) => Regex.IsMatch(file, $@"^{Features}(BattlepassS\d+|BattlePassPermanentQuests)/", RegexOptions.IgnoreCase);
    // Whether a plugin's GameFeatureData names the folders of items the backend's data has.
    public static bool HasItems(string file) => IsSeasonFeature(file) || file.StartsWith(SaveTheWorld, StringComparison.OrdinalIgnoreCase);
    public static bool IsSeasonItem(string file) => Regex.IsMatch(file, $@"^{Features}((BattlepassS\d+|BattlePassPermanentQuests)/Content/Items|Bounties/Content/HuntingPlayer/Quests/Items)/", RegexOptions.IgnoreCase);
}

sealed class AssetTypes
{
    private readonly DefaultFileProvider provider;
    private readonly List<(string Type, string BaseClass, string[] Directories)> rules = [];
    private readonly Dictionary<string, string> cache = new(StringComparer.OrdinalIgnoreCase);

    public AssetTypes(DefaultFileProvider provider)
    {
        this.provider = provider;
        var config = Encoding.UTF8.GetString(provider.SaveAsset("FortniteGame/Config/DefaultGame.ini"));
        foreach (Match line in Regex.Matches(config, @"^\+PrimaryAssetTypesToScan=\((.*)\)\s*$", RegexOptions.Multiline))
        {
            var body = line.Groups[1].Value;
            var type = Regex.Match(body, "PrimaryAssetType=\"([^\"]+)\"").Groups[1].Value;
            var baseClass = Regex.Match(body, @"AssetBaseClass=/Script/[^.]+\.(\w+)").Groups[1].Value;
            var directories = Regex.Matches(body, "Path=\"([^\"]+)\"").Select(m => m.Groups[1].Value.TrimEnd('/') + "/").ToArray();
            if (type.Length > 0 && directories.Length > 0) rules.Add((type, baseClass, directories));
        }
        // 15.00 (CL 14835335): the season is a game feature plugin (BattlepassS15), whose GameFeatureData names its own folders to scan.
        foreach (var data in provider.Files.Values.Where(f => ContentPaths.HasItems(f.Path) && f.Path.EndsWith("/Content/GameFeatureData.uasset", StringComparison.OrdinalIgnoreCase)))
        {
            var root = ContentPaths.ToGame(data.Path)[..^"GameFeatureData.uasset".Length];
            if (!provider.TryLoadPackage(data.Path, out var package)) continue;
            // 16.00 (CL 15685441): the first export of BattlepassS16's is one of its Actions, so it is picked by name.
            var feature = package.GetExports().FirstOrDefault(e => e.Name == "GameFeatureData") ?? package.GetExports().First();
            var scans = JsonNode.Parse(JsonConvert.SerializeObject(feature))!["Properties"]?["PrimaryAssetTypesToScan"]?.AsArray() ?? [];
            foreach (var scan in scans)
            {
                var directories = scan!["Directories"]!.AsArray().Select(d => root + d!["Path"]!.GetValue<string>().Trim('/') + "/").ToArray();
                rules.Add((scan["PrimaryAssetType"]!.GetValue<string>(), scan["AssetBaseClass"]!["AssetPathName"]!.GetValue<string>().Split('.').Last(), directories));
            }
        }
    }

    // Whether the game's own folders (not a plugin's) that are scanned for the type have the file.
    public bool Scans(string type, string filePath)
    {
        var gamePath = ContentPaths.ToGame(filePath);
        return gamePath.StartsWith("/Game/", StringComparison.OrdinalIgnoreCase)
            && rules.Any(rule => rule.Type == type && rule.Directories.Any(d => gamePath.StartsWith(d, StringComparison.OrdinalIgnoreCase)));
    }

    public bool IsItemPath(string filePath)
    {
        var gamePath = ContentPaths.ToGame(filePath);
        if (gamePath == filePath) return false;
        return rules.Any(rule => rule.Directories.Any(d => gamePath.StartsWith(d, StringComparison.OrdinalIgnoreCase)));
    }

    public string TemplateId(string objectPath) => TemplateId(objectPath, null, false)!;

    public string? TemplateId(string objectPath, string? exportClass, bool strict)
    {
        if (cache.TryGetValue(objectPath, out var known)) return known;
        // 4.4 (CL 4132537, a Battle Royale only archive): MetaRecipes rows name item definitions as "None" when their
        // package isn't in these paks; they are no item (Items leaves "None" out).
        if (ContentPaths.ToFile(objectPath) == objectPath)
        {
            Console.Error.WriteLine($"not an item path: \"{objectPath}\"");
            return "None";
        }

        var packagePath = ContentPaths.ToGame(ContentPaths.ToFile(objectPath.Split('.')[0]));
        var assetName = packagePath.Split('/').Last();
        var file = ContentPaths.ToFile(packagePath) + ".uasset";
        exportClass ??= provider.TryLoadPackage(file, out var package)
            ? package.GetExports().FirstOrDefault(e => e.Name.Equals(assetName, StringComparison.OrdinalIgnoreCase))?.ExportType
            : null;

        List<string> lineage = exportClass is null ? [] : ItemClasses.Lineage(exportClass).ToList();
        var candidates = rules
            .Select(rule => (rule, depth: rule.Directories.Where(d => packagePath.StartsWith(d, StringComparison.OrdinalIgnoreCase)).Select(d => d.Length).DefaultIfEmpty(-1).Max()))
            .Where(c => c.depth >= 0)
            .ToList();
        // The asset manager only registers assets whose class derives from the rule's base class.
        // Rules that share a base class (Token, DailyRewardScheduleToken) are told apart by the class name.
        var match = candidates
            .Where(c => lineage.Contains(c.rule.BaseClass))
            .OrderBy(c => lineage.IndexOf(c.rule.BaseClass))
            .ThenByDescending(c => exportClass == $"Fort{c.rule.Type}Definition" || exportClass == $"Fort{c.rule.Type}ItemDefinition")
            .ThenByDescending(c => c.depth)
            .Select(c => c.rule)
            .FirstOrDefault();
        if (match.Type is null && strict) return null;
        if (match.Type is null)
            match = candidates.OrderByDescending(c => c.depth).Select(c => c.rule).FirstOrDefault();
        if (match.Type is null)
            throw new InvalidOperationException($"No primary asset type for {objectPath} ({exportClass})");

        return cache[objectPath] = $"{match.Type}:{assetName.ToLowerInvariant()}";
    }
}

// CORE_EXTRACTOR_KEEP_GOING=1, for a build's first extraction: a table or asset the build no longer names or holds is read
// as empty and listed, the rest is still written, and the run ends with 2: its output isn't the build's whole data. Without
// it the run stops at the first one.
static class Missing
{
    static readonly bool keepGoing = Environment.GetEnvironmentVariable("CORE_EXTRACTOR_KEEP_GOING") == "1";
    public static readonly SortedSet<string> Found = new(StringComparer.Ordinal);

    public static bool Present(DefaultFileProvider provider, JsonNode? reference, string type)
    {
        if (!keepGoing) return true;
        var path = reference is JsonObject named ? (named["ObjectPath"] ?? named["AssetPathName"])?.GetValue<string>() : reference?.GetValue<string>();
        if (path is not null)
        {
            path = path.Split('.')[0];
            path = ContentPaths.ToFile(path);
            if (provider.TryLoadPackage(path + ".uasset", out var package) && package.GetExports().Any(e => e.ExportType.EndsWith(type))) return true;
        }
        var missing = $"{type} {path ?? "(no reference)"}, asked for at line {new System.Diagnostics.StackTrace(true).GetFrame(2)?.GetFileLineNumber()}";
        if (Found.Add(missing)) Console.Error.WriteLine($"MISSING {missing}");
        return false;
    }
}

static class RarityNames
{
    public static bool Renamed;
    static readonly Dictionary<string, string> earlier = new()
    {
        ["Common"] = "Handmade", ["Uncommon"] = "Ordinary", ["Rare"] = "Sturdy", ["Epic"] = "Quality", ["Legendary"] = "Fine",
        ["Mythic"] = "Elegant", ["Transcendent"] = "Masterwork", ["Unattainable"] = "Legendary"
    };
    static readonly Dictionary<string, string> build = earlier.ToDictionary(pair => pair.Value, pair => pair.Key);
    // An EFortRarity name of the build as the data writes it (the earlier name).
    public static string Earlier(string name) => Renamed && earlier.TryGetValue(name, out var old) ? old : name;
    // A rarity column of the build's tables for a name the data writes; 8.51's Epic and Badass have none in 9.00.
    public static string Column(string name) => !Renamed ? name : build.TryGetValue(name, out var now) ? now : "";
}

// An export as json. A container's packages give an object reference's path as "/Game/Dir/Name.0", a pak's as
// "FortniteGame/Content/Dir/Name.0"; everything here reads the pak's.
static class JsonConvert
{
    public static bool PackagePaths;

    public static string SerializeObject(object? value)
    {
        var json = Newtonsoft.Json.JsonConvert.SerializeObject(value);
        return PackagePaths ? ContentPaths.PluginFiles(json.Replace("\"ObjectPath\":\"/Game/", "\"ObjectPath\":\"FortniteGame/Content/")) : json;
    }
}
