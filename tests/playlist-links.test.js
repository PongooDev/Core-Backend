import { test } from "node:test";
import assert from "node:assert/strict";
import { bucketForLinkCode, playlistLinkJson, playlistLinkOf } from "../src/services/links/playlistlinks.js";
import { dedicatedServerToken, send, startBackend, userLogin } from "./helpers.js";

// 12.50's (CL-13137020) Party Royale bus queues by link code (PongooDev/CoreV2#1161): the links service answers the game's
// own playlist codes, and a ticket by link code plays the code's playlist.
const agent1250 = "Fortnite/++Fortnite+Release-12.50-CL-13137020 Windows/10.0.19045.1.256.64bit";
const as = (port, token, url) => send({ host: "127.0.0.1", port, method: "GET", path: url, headers: { "User-Agent": agent1250, Authorization: `bearer ${token}` } });

test("the bus's codes are Battle Royale playlists with their teams", () => {
  assert.equal(playlistLinkOf("987654321003").playlist, "Playlist_DefaultSquad");
  assert.equal(playlistLinkOf("9876-5432-1004").playlist, "Playlist_Respawn_24");
  assert.equal(playlistLinkOf("1234-5678-9012"), null);
  const squads = playlistLinkJson(playlistLinkOf("9876-5432-1003"), 13137020).metadata.matchmaking;
  assert.deepEqual([squads.override_Playlist, squads.mmsType, squads.playerCount, squads.playersPerTeam, squads.numberOfTeams],
    ["Playlist_DefaultSquad", "keep_full", 100, 4, 25]);
  const rumble = playlistLinkJson(playlistLinkOf("9876-5432-1004"), 13137020).metadata.matchmaking;
  assert.deepEqual([rumble.playerCount, rumble.playersPerTeam, rumble.numberOfTeams], [40, 20, 2]);
  assert.equal(bucketForLinkCode("13137020:0:EU:NoPlaylist", "9876-5432-1003"), "13137020:0:EU:Playlist_DefaultSquad");
  // A published Creative island's code (12.30's Matchmaking Portal) queues a Creative match.
  assert.equal(bucketForLinkCode("11937518:0:NAE:noplaylist", "1292-0187-4951"), "11937518:0:NAE:Playlist_Creative_Map_16");
  assert.equal(bucketForLinkCode("11937518:0:NAE:noplaylist", "not-a-code"), "11937518:0:NAE:noplaylist");
  // A bucket that already names a playlist is left as it was.
  assert.equal(bucketForLinkCode("11937518:0:NAE:Playlist_DefaultSolo", "1292-0187-4951"), "11937518:0:NAE:Playlist_DefaultSolo");
});

test("the links service answers the bus's code, and its ticket queues the code's playlist", async () => {
  const backend = await startBackend();
  try {
    const server = await dedicatedServerToken(backend.port);
    const link = await as(backend.port, server, "/links/api/fn/mnemonic/9876-5432-1004");
    assert.equal(link.status, 200);
    assert.equal(link.body.mnemonic, "9876-5432-1004");
    assert.equal(link.body.metadata.matchmaking.playerCount, 40);
    assert.equal((await as(backend.port, server, "/links/api/fn/mnemonic/1111-2222-3333")).status, 404);

    const player = await userLogin(backend.port, "bus-rider");
    const ticket = await as(backend.port, player.token, `/fortnite/api/game/v2/matchmakingservice/ticket/player/${player.accountId}` +
      `?partyPlayerIds=${player.accountId}&bucketId=13137020:0:EU:NoPlaylist&player.option.creative.islandCode=9876-5432-1003&player.option.fillTeam=true`);
    assert.equal(ticket.status, 200);
    const issued = JSON.parse(Buffer.from(ticket.body.payload, "base64").toString("utf8"));
    assert.equal(issued.bucketId, "13137020:0:EU:Playlist_DefaultSquad");
    assert.equal(issued.fillTeam, true);
  } finally {
    backend.close();
  }
});
