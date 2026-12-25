import { test } from "node:test";
import assert from "node:assert/strict";
import { bucketForLinkCode, createLinkChoices, linkPlaylistFor, playlistLinkJson, playlistLinkOf } from "../src/services/links/playlistlinks.js";
import { formTeams, playlistTeamsOf } from "../src/matchmaking/service.js";
import { playlistCuratedContent, queuedPortalIsland } from "../src/services/links/islands.js";
import { dedicatedServerToken, get, post, send, startBackend, userLogin } from "./helpers.js";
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
  assert.equal(bucketForLinkCode("13137020:0:EU:NoPlaylist", "9876-5432-1003"), "13137020:0:EU:playlist_defaultsquad");
  assert.equal(bucketForLinkCode("13137020:0:EU:NoPlaylist", "9876-5432-1003", "Playlist_DefaultDuo"), "13137020:0:EU:playlist_defaultduo");
  // A published Creative island's code (12.30's Matchmaking Portal) queues a Creative match.
  assert.equal(bucketForLinkCode("11937518:0:NAE:noplaylist", "1292-0187-4951"), "11937518:0:NAE:Playlist_Creative_Map_16");
  // From 12.60 one whose server loads the island its match names.
  assert.equal(bucketForLinkCode("14211474:0:NAE:NoPlaylist", "1292-0187-4951"), "14211474:0:NAE:Playlist_Creative_MMS_16_Player_No_MMS");
  assert.equal(bucketForLinkCode("14211474:0:NAE:NoPlaylist", "9876-5432-1003"), "14211474:0:NAE:playlist_defaultsquad");
  assert.equal(bucketForLinkCode("11937518:0:NAE:noplaylist", "not-a-code"), "11937518:0:NAE:noplaylist");
  // A bucket that already names a playlist is left as it was.
  assert.equal(bucketForLinkCode("11937518:0:NAE:Playlist_DefaultSolo", "1292-0187-4951"), "11937518:0:NAE:Playlist_DefaultSolo");
});

// Core-Backend #584.
const partyBuilds = [13137020, 13315662, 13498980, 13649278, 13777676, 13884634, 14113327, 14211474, 14312695, 14354056];
const modesOn = (modes = {}) => ({ matchmakingModes: { solo: true, duo: true, squad: true, teamRumbleSeason12: true, teamRumbleSeason13: true, teamRumbleSeason14: true, ...modes } });

test("the bus's code for small parties plays the mode that fits the party, on every build with Party Royale", () => {
  const modes = (build, settingsValue, options = {}) => [1, 2, 3, 4, 5, 16].map((size) => linkPlaylistFor("9876-5432-1003", { size, build, settingsValue, ...options }));
  const [solo, duo, trios, squad, rumble] = ["Playlist_DefaultSolo", "Playlist_DefaultDuo", "Playlist_Trios", "Playlist_DefaultSquad", "Playlist_Respawn_24"];
  for (const build of partyBuilds) {
    assert.deepEqual(modes(build, modesOn()), [solo, duo, squad, squad, rumble, rumble], `${build}: Trios is off by default`);
    assert.deepEqual(modes(build, modesOn({ triosSeason9: true })), [solo, duo, trios, squad, rumble, rumble], String(build));
    assert.deepEqual(modes(build, modesOn({ solo: false })), [duo, duo, squad, squad, rumble, rumble], String(build));
    assert.deepEqual(modes(build, modesOn({ duo: false, squad: false })), [solo, rumble, rumble, rumble, rumble, rumble], String(build));
    assert.equal(linkPlaylistFor("9876-5432-1004", { size: 2, build, settingsValue: modesOn() }), rumble);
  }
  // A mode no running server hosts gives way to the next bigger one that has a server; with none for any, the fitting one waits.
  const squadsOnly = { hasServer: (playlist) => playlist === squad };
  assert.deepEqual(modes(14211474, modesOn({ triosSeason9: true }), squadsOnly), [squad, squad, squad, squad, rumble, rumble]);
  assert.deepEqual(modes(14211474, modesOn(), { hasServer: () => false }), [solo, duo, squad, squad, rumble, rumble]);
  // With every mode off it names the party's own, which the ticket route refuses.
  assert.deepEqual(modes(14211474, modesOn({ solo: false, duo: false, squad: false, teamRumbleSeason14: false })), [solo, duo, squad, squad, rumble, rumble]);
  assert.equal(linkPlaylistFor("1292-0187-4951", { size: 1, build: 14211474, settingsValue: modesOn() }), null, "a published island is no playlist code");
});

test("a party of 5 to 16 from the bus lands on one of Team Rumble's teams", () => {
  for (const build of partyBuilds) {
    const teams = playlistTeamsOf(`${build}:0:EU:Playlist_Respawn_24`, build);
    const size = build >= 14312695 ? 16 : 20;
    assert.deepEqual([teams.maxTeamCount, teams.maxTeamSize], [2, size], String(build));
    const { playerCount, playersPerTeam } = playlistLinkJson(playlistLinkOf("9876-5432-1004"), build).metadata.matchmaking;
    assert.deepEqual([playerCount, playersPerTeam], [2 * size, size]);
    for (const count of [5, 16]) {
      const players = Array.from({ length: count }, (_, index) => `p${index}`);
      const formed = formTeams([{ players: ["other"], fill: true }, { players, fill: true }], teams, { teamsAreSquads: false, fillSquadsAsOneParty: true });
      const withParty = formed.filter((team) => team.flat().some((id) => players.includes(id)));
      assert.equal(withParty.length, 1, `${build}, ${count} players`);
      assert.deepEqual(withParty[0].flat().filter((id) => id !== "other").sort(), [...players].sort());
    }
  }
});

test("a party's tickets by a playlist code are all given the playlist of its first", () => {
  let now = 0;
  const choices = createLinkChoices({ now: () => now });
  const code = "9876-5432-1003";
  assert.equal(choices.choose(code, "a", ["a", "b"], () => "first"), "first");
  assert.equal(choices.choose(code, "b", ["b", "a"], () => "second"), "first");
  assert.equal(choices.of(code, "b"), "first");
  assert.equal(choices.of("9876-5432-1004", "b"), null);
  assert.equal(choices.choose(code, "a", ["a", "b"], () => "second"), "second", "asking again starts a new round");
  assert.equal(choices.choose(code, "b", ["b"], () => "alone"), "alone", "another party");
  now = 60_001;
  assert.equal(choices.of(code, "a"), null);
  assert.equal(choices.choose(code, "b", ["a", "b"], () => "third"), "third");
});

test("the bus's tickets and the matchmaking panel's title go by the party the party service has", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 1000 });
  const connections = [];
  try {
    const build = 14211474;
    const ask = (method, url, token, body) => {
      const text = body === undefined ? undefined : JSON.stringify(body);
      return send({ host: "127.0.0.1", port: backend.port, method, path: url, headers: { Authorization: `bearer ${token}`,
        "User-Agent": `Fortnite/++Fortnite+Release-14.00-CL-${build} Windows/10.0.19042.1.768.64bit`,
        ...(text ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) } : {}) } }, text);
    };
    const configure = async (body) => {
      const saved = await post(backend.port, "/admin/api/matchmaking/config", undefined, body);
      assert.equal(saved.status, 200, JSON.stringify(saved.body));
    };
    const players = [];
    for (const name of ["BusLeader", "BusMate", "BusThird", "BusAlone"]) players.push(await userLogin(backend.port, name));
    const [leader, mate, third, alone] = players;
    const connection = ({ accountId }) => ({ id: `${accountId}@prod.ol.epicgames.com/V2:Fortnite:WIN::1`, meta: {} });
    const party = (await ask("POST", "/party/api/v1/Fortnite/parties", leader.token, { config: { join_confirmation: false, joinability: "OPEN", max_size: 16 },
      join_info: { connection: connection(leader), meta: {} }, meta: {} })).body;
    const join = async (player) => assert.equal((await ask("POST", `/party/api/v1/Fortnite/parties/${party.id}/members/${player.accountId}/join`, player.token,
      { connection: connection(player), meta: {} })).body.status, "JOINED");
    const ticketFor = async (player, named) => {
      const ticket = await ask("GET", `/fortnite/api/game/v2/matchmakingservice/ticket/player/${player.accountId}?partyPlayerIds=${named.map(({ accountId }) => accountId).join(",")}` +
        `&bucketId=${build}:0:EU:NoPlaylist&player.option.creative.islandCode=9876-5432-1003&player.option.fillTeam=true`, player.token);
      if (ticket.status !== 200) return ticket.status;
      const { bucketId, partyPlayerIds, fillTeam } = JSON.parse(Buffer.from(ticket.body.payload, "base64").toString("utf8"));
      assert.equal(fillTeam, true);
      return `${bucketId.split(":")[3]} ${partyPlayerIds.length}`;
    };
    const titleFor = async (token) => (await ask("GET", "/links/api/fn/mnemonic/9876-5432-1003", token)).body.metadata.title;

    await join(mate);
    assert.equal(await ticketFor(alone, [alone]), "playlist_defaultsolo 1");
    assert.equal(await ticketFor(alone, players), "playlist_defaultsolo 1", "players the ticket only claims don't count");
    assert.equal(await titleFor(alone.token), "Solo");
    assert.equal(await titleFor(leader.token), "Duos", "before a ticket: the party's size");
    assert.equal(await ticketFor(leader, [leader, mate]), "playlist_defaultduo 2");
    await join(third);
    const trio = [leader, mate, third];
    assert.equal(await ticketFor(leader, trio), "playlist_defaultsquad 3");
    await configure({ modes: { triosSeason9: true } });
    assert.equal(await ticketFor(leader, trio), "playlist_trios 3");
    assert.equal(await titleFor(mate.token), "Trios");

    await configure({ serverGameModes: [{ address: "127.0.0.1", port: 7778, modes: ["squad"] }] });
    const portServer = async (name, port, playlists) => {
      const server = await userLogin(backend.port, name);
      const session = (await ask("POST", "/fortnite/api/matchmaking/session", server.token, { ownerId: server.accountId, ownerName: name, serverName: name,
        serverAddress: "127.0.0.1", serverPort: port, maxPublicPlayers: 100, maxPrivatePlayers: 0, buildUniqueId: String(build), attributes: { REGION_s: "EU" } })).body;
      const ticket = await ask("GET", `/fortnite/api/game/v2/matchmakingservice/ticket/session/${session.id}?bucketIds=` +
        `${encodeURIComponent(`${build}:0:EU:${playlists}`)}&minPlayers=1&maxPlayers=100`, server.token);
      const socket = await matchmakingClient(backend.port, authorizationOf(ticket.body));
      connections.push(socket);
      assert.equal(JSON.parse(await socket.next()).name, "Registered");
      return socket;
    };
    // Party Royale's own server hosts no other playlist: the party waits for a Trios server.
    await portServer("PapayaServer", 7779, "Playlist_Papaya:**");
    assert.equal(await ticketFor(leader, trio), "playlist_trios 3");
    // The leader's ticket decides for the party, also when the servers change before the others ask. Asking again, the
    // party goes to the one server there is, which hosts Squads only, and so does a solo player.
    await portServer("SquadsServer", 7778, "**");
    assert.equal(await ticketFor(mate, trio), "playlist_trios 3");
    assert.equal(await titleFor(mate.token), "Trios");
    assert.equal(await ticketFor(leader, trio), "playlist_defaultsquad 3");
    assert.equal(await titleFor(leader.token), "Squads");
    assert.equal(await ticketFor(alone, [alone]), "playlist_defaultsquad 1");
    // A server's portal asks for every party at once: no one mode's title, and room for any party.
    const link = (await ask("GET", "/links/api/fn/mnemonic/9876-5432-1003", await dedicatedServerToken(backend.port))).body.metadata;
    assert.deepEqual([link.title, link.matchmaking.playerCount], ["Battle Royale", 100]);

    const anyServer = await portServer("AnyServer", 7777, "**");
    assert.equal(await ticketFor(alone, [alone]), "playlist_defaultsolo 1");

    // A solo player from the bus and one from the lobby share the one server's match.
    const lobby = await userLogin(backend.port, "LobbyAlone");
    for (const [player, query] of [[alone, "NoPlaylist&player.option.creative.islandCode=9876-5432-1003"], [lobby, "playlist_defaultsolo"]]) {
      const ticket = await ask("GET", `/fortnite/api/game/v2/matchmakingservice/ticket/player/${player.accountId}?partyPlayerIds=${player.accountId}` +
        `&player.option.fillTeam=true&bucketId=${build}:0:EU:${query}`, player.token);
      connections.push(await matchmakingClient(backend.port, authorizationOf(ticket.body)));
    }
    const { name, payload } = JSON.parse(await anyServer.next());
    assert.equal(name, "AssignMatch");
    assert.match(payload.bucketId, /:playlist_defaultsolo$/);
    assert.deepEqual(payload.teams.flat(2).sort(), [alone.accountId, lobby.accountId].sort());

    // Switched off by the host: the next bigger mode; every mode off: refused, as from the lobby.
    await configure({ modes: { solo: false } });
    assert.equal(await ticketFor(alone, [alone]), "playlist_defaultduo 1");
    await configure({ modes: { solo: false, duo: false, triosSeason9: false, squad: false, teamRumbleSeason14: false } });
    assert.equal(await ticketFor(alone, [alone]), 400);
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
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
    assert.equal(issued.bucketId, "13137020:0:EU:playlist_defaultsolo");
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

// PongooDev/CoreV2#1228: servers that were up before the ticket played an earlier portal's island.
test("each portal's island is the one its match names, on servers that were waiting before the ticket", async () => {
  const build = 14211474;
  const backend = await startBackend();
  const connections = [];
  try {
    const ask = (method, url, token, body) => {
      const text = body === undefined ? undefined : JSON.stringify(body);
      return send({ host: "127.0.0.1", port: backend.port, method, path: url, headers: { Authorization: `bearer ${token}`,
        "User-Agent": `Fortnite/++Fortnite+Release-14.00-CL-${build} Windows/10.0.19042.1.768.64bit`,
        ...(text ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) } : {}) } }, text);
    };
    const servers = [];
    for (const port of [7777, 7778, 7779]) {
      const server = await userLogin(backend.port, `PortalServer${port}`);
      const session = (await ask("POST", "/fortnite/api/matchmaking/session", server.token, { ownerId: server.accountId, ownerName: "server", serverName: `Server${port}`,
        serverAddress: "127.0.0.1", serverPort: port, maxPublicPlayers: 100, maxPrivatePlayers: 0, buildUniqueId: String(build), attributes: { REGION_s: "EU" } })).body;
      const ticket = await ask("GET", `/fortnite/api/game/v2/matchmakingservice/ticket/session/${session.id}?bucketIds=` +
        `${encodeURIComponent(`${build}:0:EU:**`)}&minPlayers=1&maxPlayers=100`, server.token);
      const socket = await matchmakingClient(backend.port, authorizationOf(ticket.body));
      connections.push(socket);
      assert.equal(JSON.parse(await socket.next()).name, "Registered");
      servers.push(socket);
    }
    const queuedBefore = queuedPortalIsland();
    const enter = async (player, code) => {
      const ticket = await ask("GET", `/fortnite/api/game/v2/matchmakingservice/ticket/player/${player.accountId}?partyPlayerIds=${player.accountId}` +
        `&bucketId=${build}:0:EU:NoPlaylist&player.option.creative.islandCode=${code}`, player.token);
      assert.equal(ticket.status, 200, JSON.stringify(ticket.body));
      connections.push(await matchmakingClient(backend.port, authorizationOf(ticket.body)));
    };
    const assigned = async (socket) => {
      const { name, payload } = JSON.parse(await socket.next());
      assert.equal(name, "AssignMatch");
      assert.match(payload.bucketId, /:Playlist_Creative_MMS_16_Player_No_MMS$/);
      return [(payload.matchOptionsV2 ?? payload.matchOptions)["match.option.creative.islandCode"], payload.teams.flat(2)];
    };
    const [one, two] = [await userLogin(backend.port, "PortalOne"), await userLogin(backend.port, "PortalTwo")];
    await enter(one, "1292-0187-4951");
    await enter(two, "5438-2193-8296");
    // The same player takes another portal right after: that island's match, not their last one.
    await enter(one, "6173-6896-2569");
    assert.deepEqual([await assigned(servers[0]), await assigned(servers[1]), await assigned(servers[2])],
      [["1292-0187-4951", [one.accountId]], ["5438-2193-8296", [two.accountId]], ["6173-6896-2569", [one.accountId]]]);
    assert.equal(queuedPortalIsland(), queuedBefore, "nothing is left to the hotfix");
  } finally {
    for (const connection of connections) connection.close();
    backend.close();
  }
});
