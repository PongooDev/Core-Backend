import { test } from "node:test";
import assert from "node:assert/strict";
import { bucketForLinkCode, playlistLinkJson, playlistLinkOf } from "../src/services/links/playlistlinks.js";
import { playlistCuratedContent, queuedPortalIsland } from "../src/services/links/islands.js";
import { dedicatedServerToken, get, send, startBackend, userLogin } from "./helpers.js";
import { authorizationOf, matchmakingClient } from "./matchmaking-client.js";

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
    // CoreV2's own request names no build ("Core V2"): the same link, not one with room for a single player.
    const byCore = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/links/api/fn/mnemonic/9876-5432-1004",
      headers: { "User-Agent": "Core V2", Authorization: `bearer ${server}` } });
    assert.deepEqual(byCore.body.metadata.matchmaking, link.body.metadata.matchmaking);
    assert.equal((await as(backend.port, server, "/links/api/fn/mnemonic/1111-2222-3333")).status, 404);

    const player = await userLogin(backend.port, "bus-rider");
    const ticket = await as(backend.port, player.token, `/fortnite/api/game/v2/matchmakingservice/ticket/player/${player.accountId}` +
      `?partyPlayerIds=${player.accountId}&bucketId=13137020:0:EU:NoPlaylist&player.option.creative.islandCode=9876-5432-1003&player.option.fillTeam=true`);
    assert.equal(ticket.status, 200);
    const issued = JSON.parse(Buffer.from(ticket.body.payload, "base64").toString("utf8"));
    assert.equal(issued.bucketId, "13137020:0:EU:Playlist_DefaultSquad");
    assert.equal(issued.fillTeam, true);

    // Queued names the code, which the game's matchmaking panel asks the links service for (PongooDev/CoreV2#1216).
    const queuedStatus = async (body) => {
      const connection = await matchmakingClient(backend.port, authorizationOf(body));
      for (let index = 0; index < 2; index++) await connection.next();
      const { payload } = JSON.parse(await connection.next());
      assert.equal(payload.state, "Queued");
      connection.close();
      return payload.status;
    };
    assert.deepEqual(await queuedStatus(ticket.body), { "ticket.status.creative.islandCode": "9876-5432-1003" });
    const lobby = await as(backend.port, player.token, `/fortnite/api/game/v2/matchmakingservice/ticket/player/${player.accountId}` +
      `?partyPlayerIds=${player.accountId}&bucketId=13137020:0:EU:Playlist_DefaultSquad`);
    assert.deepEqual(await queuedStatus(lobby.body), {}, "a ticket without a link code names none");
  } finally {
    backend.close();
  }
});

test("a Matchmaking Portal's published island queues the direct playlist without touching the admin's settings", async () => {
  // The island goes first in Playlist_Creative_Map_16's PlaylistCuratedContent, ahead of an admin's codes for it.
  const links = { get: (code) => ({ mnemonic: code }), fileOf: () => process.execPath };
  const admin = { creativeLtmIslands: { Playlist_Creative_Map_16: ["1111-2222-3333"] } };
  assert.deepEqual(playlistCuratedContent(11937518, links, admin, "1292-0187-4951"),
    ['PlaylistCuratedContent=(("Playlist_Creative_Map_16",(CuratedLinkCodes=("1292-0187-4951","1111-2222-3333"))))']);
  assert.deepEqual(playlistCuratedContent(11937518, links, {}, null), [], "no portal island, no admin code: no line");

  const backend = await startBackend();
  try {
    const map16Codes = async () => (await get(backend.port, "/admin/api/creative")).body.ltmIslands.find((ltm) => ltm.playlistName === "Playlist_Creative_Map_16").codes;
    assert.deepEqual(await map16Codes(), []);
    const player = await userLogin(backend.port, "portal-rider");
    const agent1230 = "Fortnite/++Fortnite+Release-12.30-CL-11937518 Windows/10.0.19045.1.256.64bit";
    const ticket = await send({ host: "127.0.0.1", port: backend.port, method: "GET", headers: { "User-Agent": agent1230, Authorization: `bearer ${player.token}` },
      path: `/fortnite/api/game/v2/matchmakingservice/ticket/player/${player.accountId}?partyPlayerIds=${player.accountId}` +
        "&bucketId=11937518:0:NAE:noplaylist&player.option.creative.islandCode=1292-0187-4951" });
    assert.equal(ticket.status, 200, JSON.stringify(ticket.body));
    const issued = JSON.parse(Buffer.from(ticket.body.payload, "base64").toString("utf8"));
    assert.equal(issued.bucketId, "11937518:0:NAE:Playlist_Creative_Map_16");
    assert.equal(queuedPortalIsland(), "1292-0187-4951");
    assert.deepEqual(await map16Codes(), [], "the admin's Map_16 codes stay as they were");
  } finally {
    backend.close();
  }
});
