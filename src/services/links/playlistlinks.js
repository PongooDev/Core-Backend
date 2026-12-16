import { playlistIdOfName } from "../../events/ltms.js";
import { teamsOfPlaylist } from "../../matchmaking/service.js";
import { linksNamespace, normalizeMnemonic } from "./islands.js";

// The links the game's own code names for Battle Royale playlists (PongooDev/CoreV2#1161): 12.50's (CL-13137020)
// Party Royale bus (BP_Papaya_MatchmakingBus, an AFortMatchmakingActor) queues by link code, not by playlist. Its code
// comes from AFortMatchmakingActor::GetMMSCodeForLocalPlayerParty (0x1EF5840), by the party's size, from the console
// variables FortMatchmakingActor.SoloBR, DuoBR and SquadBR ("The Link code that corresponeds to the playlist that parties
// of 1 should play.", 9876-5432-1003 for all three) and BigTeamBR (parties of 5 or more, 9876-5432-1004, also the bus's
// own IslandCode_Knob, which the server's portal asks the links service for as it begins play). The client then sends
// UFortMatchmakingV2::StartMatchmakingByLinkCode's ticket (0x21B9200): playlist NoPlaylist, player.option.creative.
// islandCode=<code> and player.option.fillTeam=true, and Epic's matchmaking service played the link's playlist.
// 🟡 Epic's links behind the two codes aren't known (no 12.50 links answer survives): 1003, every party of up to four,
// is Squads with fill; 1004, the bigger parties (Party Royale took parties of up to 16), Team Rumble, the one default
// playlist of 12.50's lobby (FrontEndPlaylistData: Solo, Duos, Squads, Team Rumble) with room for them.
const playlistLinks = {
  "9876-5432-1003": { playlist: "Playlist_DefaultSquad", title: "Squads" },
  "9876-5432-1004": { playlist: "Playlist_Respawn_24", title: "Team Rumble" }
};
const epicAccountId = "epic";
const maxPlayers = 100;
const created = "2020-04-30T00:00:00.000Z";

// The link of a playlist code, or null: {mnemonic, playlist, title}.
export function playlistLinkOf(mnemonic) {
  const code = normalizeMnemonic(mnemonic);
  const link = code ? playlistLinks[code] : null;
  return link ? { mnemonic: code, ...link } : null;
}

// The links service's answer for it, as a published island's (islands.js linkJson) with its matchmaking in metadata
// (FCreativeLoadedLinkData::MatchmakingSettings, which the client's portal checks the party against: PlayerCount, or
// PlayersPerTeam for respect_parties; 12.50 0x1F00820). The teams are the playlist's own (matchmaking/service.js), at
// most a Battle Royale island's 100 players (the server's table gives Squads 100 teams of 4, its most, not its count).
export function playlistLinkJson(link, build) {
  const teams = teamsOfPlaylist(playlistIdOfName(link.playlist, build ?? undefined), build ?? null) ?? { maxTeamCount: 1, maxTeamSize: 1 };
  const playerCount = Math.min(teams.maxTeamCount * teams.maxTeamSize, maxPlayers);
  const numberOfTeams = Math.ceil(playerCount / teams.maxTeamSize);
  return {
    namespace: linksNamespace,
    accountId: epicAccountId,
    creatorName: "Epic",
    mnemonic: link.mnemonic,
    linkType: "BR:Playlist",
    metadata: {
      title: link.title,
      locale: "en",
      matchmaking: {
        override_Playlist: link.playlist,
        mmsType: "keep_full",
        mmsPrivacy: "Public",
        minimumNumberOfPlayers: 1,
        maximumNumberOfPlayers: playerCount,
        playerCount,
        numberOfTeams,
        playersPerTeam: teams.maxTeamSize,
        bAllowJoinInProgress: false,
        joinInProgressType: "Spectate",
        joinInProgressTeam: 255
      }
    },
    version: 1,
    active: true,
    disabled: false,
    created,
    published: created,
    descriptionTags: [],
    moderationStatus: "Approved"
  };
}

// A ticket's bucket with the link's playlist in place of the client's NoPlaylist (<netcl>:0:<region>:<playlist>), or the
// bucket as it was for a code that isn't a playlist's. A published Creative island's code (12.30's Matchmaking Portal,
// StartMatchmakingByLinkCode) queues the same way: NoPlaylist with player.option.creative.islandCode. Its match is a
// Creative one, so the bucket names Playlist_PlaygroundV2, the playlist a Creative server registers for; without this
// no server takes the ticket and the party queues forever ("No server is registered for ...:noplaylist", seen live
// 2026-12-16). 🟡 Epic's own override for a published island isn't recorded; Playlist_PlaygroundV2 is Core's choice,
// the Creative playlist of these builds (events/ltms.js).
export function bucketForLinkCode(bucketId, mnemonic) {
  const link = playlistLinkOf(mnemonic);
  const parts = String(bucketId ?? "").split(":");
  if (parts.length < 4) return String(bucketId ?? "");
  if (link) parts[3] = link.playlist;
  else if (normalizeMnemonic(mnemonic) && /^noplaylist$/i.test(parts[3])) parts[3] = "Playlist_PlaygroundV2";
  else return String(bucketId ?? "");
  return parts.join(":");
}
