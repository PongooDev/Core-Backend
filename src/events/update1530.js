// The Boundless superheroes are out of competitive modes from 4 February 2021 until Update v15.40: Epic said the ten outfits are disabled there and a player who
// picks one appears as a default outfit (reported that day), after 15.30's own fix of their all black and all white colours was got around.
// Epic's switch for it is the hotfix's: UFortGameInstance's CosmeticsBlacklistedByHotfixInCompetitive, a config TSet<FString> of primary asset ids
// ("AthenaCharacter:CID_..."). 15.30 0x262FDE0 (by the item) and 0x26302D0 (by the id) look an item up in it while the playlist is a tournament or has
// bUseMultidivisionQueues (Arena). 🟡 The hotfix's own text isn't kept. It is on for all of 15.30, whose days here begin two earlier.
export const update1530Build = 15341163;
const boundlessOutfits = ["CID_855_Athena_Commando_M_Elastic", "CID_856_Athena_Commando_M_Elastic_B", "CID_857_Athena_Commando_M_Elastic_C", "CID_858_Athena_Commando_M_Elastic_D",
  "CID_859_Athena_Commando_M_Elastic_E", "CID_860_Athena_Commando_F_Elastic", "CID_861_Athena_Commando_F_Elastic_B", "CID_862_Athena_Commando_F_Elastic_C",
  "CID_863_Athena_Commando_F_Elastic_D", "CID_864_Athena_Commando_F_Elastic_E"].map((name) => `AthenaCharacter:${name}`);

// DefaultGame.ini's section for the build, "" elsewhere.
export const competitiveCosmeticsSection = (changelist) => (Number(changelist) === update1530Build
  ? ["[/Script/FortniteGame.FortGameInstance]", `CosmeticsBlacklistedByHotfixInCompetitive=(${boundlessOutfits.map((id) => `"${id}"`).join(",")})`, ""].join("\r\n") : "");
