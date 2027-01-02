// The items the client's Creative menu hides although their row of CreativeItemDefList is included (Core-Backend #621, the Llama-tron
// and the Matchmaking Portal), and what shows them. creativeinventory.js asks for them: the admin panel's switch hiddenCreativeItems
// for all, the host's own list for the ones it names; otherwise they stay hidden, as Epic shipped them.
//
// 15.50 (CL-15526472) to 16.10: an item with a tag under Creative.Beta needs the account permission fortnite:creative:beta:<last part>
// (16.10 0x46B81F0, 0x46B8048), unless UFortRuntimeOptions' CreativeBetaStateOverrides has the tag with bEnabled false: then everyone
// has it. One tag is all its items', so the early-access islands of Island Select come with it, and the rows of the other items
// are switched off again (betaRowsOff). The items are those of the 16.00 and 16.10 paks (🟡 15.50's Llama-tron is taken to have the same tag).
const tagBuild = 15526472;
const taggedItems = { creative_playsetgrenade_instance_cp_devices_tvscreen: 15526472, tid_creative_tvscreen: 15526472, pgid_cp_device_savepoint: 15913292 };
const tagLine = '+CreativeBetaStateOverrides=(Tag=(TagName="Creative.Beta.EarlyAccess"),bEnabled=false)';

// 16.20 (CL-15987165): the tags no longer count. UFortRuntimeOptions' CreativeBetaPermissions names each hidden thing and the
// permissions that show it (0x480AC20); what isn't in it is everyone's. A "-" line takes a row out only when its text is the one of
// the paks' DefaultRuntimeOptions.ini, so that is what these are. The Mannequin's item is called otherwise there, so only its options
// are hidden. Not here: the rows of the islands and island settings, and Support-A-Creator, whose asset isn't in the paks.
const permissionBuild = 15987165;
const early = ["EarlyAccess", "Developer"];
const llamaTron = ["DeviceLlamatron", ...early];
const permissionRows = {
  creative_playsetgrenade_instance_cp_devices_tvscreen: [["Consumable:Creative_PlaysetGrenade_Instance_CP_Devices_TVScreen", llamaTron], ["Object:BP_Creative_TV_Stream_C", llamaTron]],
  pgid_cp_device_savepoint: [["Consumable:pgid_cp_device_savepoint", early], ["Object:Device_SavePoint_C", early]],
  pgid_cp_devices_mannequin: ["Consumable:PGID_Mannequin", "PlaylistUserOption:Knob_Device_Common_CustomizationSlot",
    ...["DevInteractType", "ShowStore", "StoreText", "TimeApplied"].map((option) => `PlaylistUserOption:Device_Mannequin_${option}_UserOption`),
    ...["EquipPlayerwhenReceivingFrom", "RemoveAnyCustomizationWhenReceivingFrom", "RemoveCustomizationWhenReceivingFrom"].map((message) => `GameplayMessageComponent:Creative_Device_Mannequin_C_${message}`)]
    .map((id) => [id, ["Developer"]]),
  pgid_device_boat_spawner: [["Consumable:PGID_Device_Boat_Spawner", ["Developer"]]],
  creative_playsetgrenade_instance_cp_devices_itemspawner: [["Consumable:Creative_PlaysetGrenade_Instance_CP_Devices_ItemSpawner", ["Deprecated"]]],
  ...Object.fromEntries(["ShoppingCartSpawner", "GolfCartSpawner", "QuadSpawner", "BiplaneSpawner", "HoverboardSpawner", "CannonSpawner", "BallerSpawner",
    "MechSpawner", "Minigame_Spawner", "Player_Start_Plate_VR_T01", "PlayerCheckpoint"].map((name) => [`tid_floor_${name}`.toLowerCase(), [[`Trap:TID_Floor_${name}`, ["Deprecated"]]]]))
};
// 16.30 (CL-16163563): the rows are the playsets' own, everyone has the Save Point, and the Mannequin and its store are hidden again. Its file's lines.
const playsetBuild = 16163563;
const partners = ["DeviceLlamatron", ...early, "Partner"];
const mannequinRows = (suffix) => [...["Knob_Device_Common_CustomizationSlot", "Device_Mannequin_DevInteractType_UserOption", "Device_Mannequin_TimeApplied_UserOption"].map((option) => `PlaylistUserOption:${option}`),
  ...["EquipPlayerwhenReceivingFrom", "RemoveAnyCustomizationWhenReceivingFrom", "RemoveCustomizationWhenReceivingFrom"].map((message) => `GameplayMessageComponent:Creative_Device_Mannequin${suffix}_C_${message}`)]
  .map((id) => [id, ["Developer"]]);
const playsetPermissionRows = {
  pid_cp_devices_tvscreen: [["Playset:PID_CP_Devices_TVScreen", partners], ["CreativeDeviceProp:BP_Creative_TV_Stream_C", partners]],
  pid_cp_devices_mannequin: [["Playset:PID_CP_Devices_Mannequin", ["Developer", "DeviceMannequin"]], ["CreativeDeviceProp:Creative_Device_Mannequin_C", partners], ...mannequinRows("")],
  pid_cp_devices_mannequinstore: [["Playset:PID_CP_Devices_MannequinStore", ["Developer", "Partner", "DeviceMannequinStore"]], ["CreativeDeviceProp:Creative_Device_Mannequin_Store_C", partners], ...mannequinRows("_Store")],
  pid_device_boat_spawner: [["Playset:PID_Device_Boat_Spawner", ["Developer"]]],
  pid_cp_relevancy_test: [["Playset:PID_CP_Relevancy_TEST", ["Developer"]]],
  ...Object.fromEntries(Object.entries(permissionRows).filter(([name]) => name.startsWith("tid_floor_")))
};
// 16.40 (CL-16218553) hides the Mannequin's device from partners too, adds the Clapboard, and gives everyone the Boat Spawner. Its file's lines.
const clapboardBuild = 16218553;
const clapboardPermissionRows = { ...Object.fromEntries(Object.entries(playsetPermissionRows).filter(([name]) => name !== "pid_device_boat_spawner")),
  pid_cp_devices_mannequin: [["Playset:PID_CP_Devices_Mannequin", ["Developer", "DeviceMannequin"]], ["CreativeDeviceProp:Creative_Device_Mannequin", ["Developer", "DeviceMannequin"]], ...mannequinRows("")],
  pid_cp_devices_mannequinstore: [["Playset:PID_CP_Devices_MannequinStore", ["Developer", "Partner", "DeviceMannequinStore"]],
    ["CreativeDeviceProp:Creative_Device_Mannequin_Store_C", ["DeviceMannequinStore", ...early, "Partner"]], ...mannequinRows("_Store")],
  pid_cp_devices_clapboard: [["Playset:PID_CP_Devices_Clapboard", ["Developer", "DeviceClapboard"]], ["CreativeDeviceProp:Creative_Device_StreamClapboard_C", ["Developer", "DeviceClapboard"]]]
};
const permissionsOn = (build) => (build >= clapboardBuild ? clapboardPermissionRows : build >= playsetBuild ? playsetPermissionRows : build >= permissionBuild ? permissionRows : {});
const permissionLine = ([id, permissions]) => `-CreativeBetaPermissions=(PrimaryAssetId="${id}",PermissionTagContainer=(${permissions.map((name) => `"${name}"`).join(",")}))`;

// 14.30 (CL-14456520): the menu drops the items tagged Athena.Creative.MM unless bIsMatchmakingEnabledForPlayers holds and the account
// has the permission below (16.10 0x4AD2FB4; not in 14.20), which the client reads from the creative profile's stat "permissions",
// a list of names (0x11B776C).
const portalBuild = 14456520;
const portalOn = (build) => (build >= playsetBuild ? "pid_cp_devices_matchmakingportal" : "cp_playsetgrenade_instance_devices_matchmakingportal");
const portalPermission = "fortnite:creative:MatchmakingEnabled";

const taggedOn = (build) => (build >= tagBuild && build < permissionBuild ? Object.keys(taggedItems).filter((name) => build >= taggedItems[name]) : []);

// The lower-case names of the items a build's menu hides this way.
export function betaItems(changelist) {
  const build = Number(changelist);
  return new Set([...(build >= portalBuild ? [portalOn(build)] : []), ...taggedOn(build), ...Object.keys(permissionsOn(build))]);
}

// asked: whether an item, by its lower-case name, is to be shown. The lines for DefaultRuntimeOptions.ini.
export function betaRuntimeOptions(changelist, asked) {
  const build = Number(changelist);
  return [
    ...(taggedOn(build).some(asked) ? [tagLine] : []),
    ...new Set(Object.entries(permissionsOn(build)).filter(([name]) => asked(name)).flatMap(([, rows]) => rows.map(permissionLine))),
    ...(build >= portalBuild && asked(portalOn(build)) ? ["bIsMatchmakingEnabledForPlayers=true"] : [])];
}

// The items the tag's line would show though nobody asked for them.
export function betaRowsOff(changelist, asked) {
  const tagged = taggedOn(Number(changelist));
  return new Set(tagged.some(asked) ? tagged.filter((name) => !asked(name)) : []);
}

// The portal's permission, given while it is asked for and taken back afterwards. tracker: the creative profile's.
export function settlePortalPermission(tracker, changelist, asked) {
  if (!(Number(changelist) >= portalBuild)) return;
  const portal = portalOn(Number(changelist));
  const stat = tracker.profile.stats.attributes.permissions;
  const held = Array.isArray(stat) ? stat : [];
  if (held.includes(portalPermission) === asked(portal)) return;
  tracker.setStat("permissions", asked(portal) ? [...held, portalPermission] : held.filter((name) => name !== portalPermission));
}
