import { hasLtm, ltmModes, ltmOfBucketPlaylist, ltmOn } from "../../events/ltms.js";
import { playlistTeamsOf } from "../../matchmaking/service.js";
import { linksNamespace, normalizeMnemonic, portalDirectPlaylist } from "./islands.js";

export { portalDirectPlaylist };

// The links the game's own code names for Battle Royale playlists (PongooDev/CoreV2#1161): 12.50's (CL-13137020)
// Party Royale bus (BP_Papaya_MatchmakingBus, an AFortMatchmakingActor) queues by link code, not by playlist. Its code
// comes from AFortMatchmakingActor::GetMMSCodeForLocalPlayerParty (0x1EF5840), by the party's size, from the console
// variables FortMatchmakingActor.SoloBR, DuoBR and SquadBR ("The Link code that corresponeds to the playlist that parties
// of 1 should play.", 9876-5432-1003 for all three) and BigTeamBR (parties of 5 or more, 9876-5432-1004, also the bus's
// own IslandCode_Knob, which the server's portal asks the links service for as it begins play). The client then sends
// UFortMatchmakingV2::StartMatchmakingByLinkCode's ticket (0x21B9200): playlist NoPlaylist, player.option.creative.
// islandCode=<code> and player.option.fillTeam=true, and Epic's matchmaking service played the link's playlist.
// 13.40 and 14.00 to 14.20 have the same variables and codes.
// 🟡 Epic's links behind the two codes aren't known (no 12.50 links answer survives). 1003, every party of up to four, is
// the mode that fits the party (Core-Backend #584): Solo, Duos, Trios or Squads, with fill. 1004, the bigger parties (Party
// Royale took parties of up to 16), is Team Rumble, the one default playlist of 12.50's lobby (FrontEndPlaylistData: Solo,
// Duos, Squads, Team Rumble) with room for them: teams of 20, from 14.10 on of 16.
const partyCode = "9876-5432-1003";
const bigTeam = { playlist: "Playlist_Respawn_24", title: "Team Rumble" };
// Smallest first. mode: a default playlist's switch (ltms.js ltmModes); the others are LTMs, by their PlaylistName.
const partyModes = [
  { playlist: "Playlist_DefaultSolo", title: "Solo", mode: "solo", size: 1 },
  { playlist: "Playlist_DefaultDuo", title: "Duos", mode: "duo", size: 2 },
  { playlist: "Playlist_Trios", title: "Trios", size: 3 },
  { playlist: "Playlist_DefaultSquad", title: "Squads", mode: "squad", size: 4 },
  { ...bigTeam, size: Infinity }
];
const playlistLinks = {
  // For an asker that is no player (the server's portal, whose one link is for every party): a title right for all of
  // them, and matchmaking settings with room for each (the client's portal checks the party against them, below).
  [partyCode]: { playlist: "Playlist_DefaultSquad", title: "Battle Royale" },
  "9876-5432-1004": bigTeam
};
const epicAccountId = "epic";
const maxPlayers = 100;
// The build whose teams an asker without one is told: 12.50, the first with the codes. CoreV2 asks for the portal's code
// with its own requests (FortPortalComponent.cpp, User-Agent "Core V2"), which name no build.
const firstBuild = 13137020;
const created = "2020-04-30T00:00:00.000Z";

// The link of a playlist code, or null: {mnemonic, playlist, title}; with a playlist of linkPlaylistFor's, that one's.
export function playlistLinkOf(mnemonic, playlist = null) {
  const code = normalizeMnemonic(mnemonic);
  const link = code ? playlistLinks[code] : null;
  if (!link) return null;
  const { title, playlist: name } = partyModes.find((entry) => entry.playlist === playlist) ?? link;
  return { mnemonic: code, playlist: name, title };
}

function modeOn({ playlist, mode }, build, settingsValue) {
  if (mode) return ltmModes(build, settingsValue)?.[mode] !== false;
  const ltm = ltmOfBucketPlaylist({ playlistName: playlist }, build);
  return Boolean(ltm) && hasLtm(ltm.id, build) && ltmOn(ltm.id, build, settingsValue);
}

// The playlist a code plays for a party of `size`, by name (14.10's PlaylistId 280 is two modes), or null for a code that
// is no playlist's. For 1003 the smallest mode with room for the party that the host has on; of those, the first that
// hasServer(playlist) says a running server hosts, so a host whose servers play Squads only still gets everyone from the
// bus into a match. With no such server it is the smallest that is on, which waits for one as from the lobby. With none on
// it is the party's own default mode, which the ticket route refuses.
export function linkPlaylistFor(mnemonic, { size = 1, build = null, settingsValue, hasServer = () => true } = {}) {
  const link = playlistLinkOf(mnemonic);
  if (!link || link.mnemonic !== partyCode) return link?.playlist ?? null;
  const fitting = partyModes.filter((entry) => entry.size >= size);
  const on = fitting.filter((entry) => modeOn(entry, build ?? firstBuild, settingsValue));
  return (on.find((entry) => hasServer(entry.playlist)) ?? on[0] ?? fitting.find((entry) => entry.mode) ?? fitting[0]).playlist;
}

// The playlists the latest tickets by a playlist code were given. Each of a party's players asks for their own ticket, the
// leader's first, and a party split over two playlists would be split over two matches: a member's ticket takes the
// playlist their party's first was given. A player who asks again starts a new round.
export function createLinkChoices({ followMs = 60_000, now = () => Date.now() } = {}) {
  const rounds = new Map();
  const prune = () => {
    for (const [key, round] of rounds) if (now() - round.at > followMs) rounds.delete(key);
  };
  return {
    // The playlist of accountId's ticket by the code for the party (its account ids); pick() chooses a new round's.
    choose(mnemonic, accountId, party, pick) {
      prune();
      const code = normalizeMnemonic(mnemonic);
      const key = `${code}|${[...new Set(party)].sort().join(",")}`;
      const round = rounds.get(key);
      if (round && !round.asked.has(accountId)) {
        round.asked.add(accountId);
        return round.playlist;
      }
      const playlist = pick();
      rounds.delete(key);
      rounds.set(key, { code, playlist, at: now(), asked: new Set([accountId]) });
      return playlist;
    },
    // The playlist accountId's latest ticket by the code was given, or null.
    of(mnemonic, accountId) {
      prune();
      const code = normalizeMnemonic(mnemonic);
      return [...rounds.values()].reverse().find((round) => round.code === code && round.asked.has(accountId))?.playlist ?? null;
    }
  };
}

// The links service's answer for it, as a published island's (islands.js linkJson) with its matchmaking in metadata
// (FCreativeLoadedLinkData::MatchmakingSettings, which the client's portal checks the party against: PlayerCount, or
// PlayersPerTeam for respect_parties; 12.50 0x1F00820). The teams are the playlist's own (matchmaking/service.js), at
// most a Battle Royale island's 100 players (the server's table gives Squads 100 teams of 4, its most, not its count).
export function playlistLinkJson(link, build) {
  const teams = playlistTeamsOf(`${build ?? firstBuild}:0:*:${link.playlist}`, build ?? firstBuild) ?? { maxTeamCount: 1, maxTeamSize: 1 };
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

// A ticket's bucket with the link's playlist (or the one linkPlaylistFor chose) in place of the client's NoPlaylist
// (<netcl>:0:<region>:<playlist>), or the bucket as it was for a code that isn't a playlist's. The name is lowercased as
// the lobby's buckets have it: a queue is its bucket's text (matchmaking/service.js bucketKey), so the bus's players and
// the lobby's meet in one match. A published Creative island's code (12.30's Matchmaking Portal,
// StartMatchmakingByLinkCode) queues the same way: NoPlaylist with player.option.creative.islandCode. Its match is a
// Creative one. It must not name Playlist_PlaygroundV2: that is the hub, and the assigned server loaded the hub
// instead of the destination island (seen live 2026-12-16). A play-only Creative playlist (10.40's
// Playlist_Creative_Map_16, events/ltms.js) loads Athena_Playground + PG_Island_GroupMaster_DirectMatch, whose one
// island volume loads PlaylistCuratedContent's first code for the playlist directly: the island itself is the
// match, as Beach Assault (Creative) does with its admin-set code. The ticket route queues the destination code
// for this playlist's PlaylistCuratedContent (islands.js queuePortalIsland), so a server started after
// the ticket reads it from its hotfix; the code also rides AssignMatch. 🟡 Epic's own override for a published
// island isn't recorded; Map_16 (16 players) is Core's choice (islands.js portalDirectPlaylist).
export function bucketForLinkCode(bucketId, mnemonic, playlist = null) {
  const link = playlistLinkOf(mnemonic, playlist);
  const parts = String(bucketId ?? "").split(":");
  if (parts.length < 4) return String(bucketId ?? "");
  if (link) parts[3] = link.playlist.toLowerCase();
  else if (normalizeMnemonic(mnemonic) && /^noplaylist$/i.test(parts[3])) parts[3] = portalDirectPlaylist;
  else return String(bucketId ?? "");
  return parts.join(":");
}
