import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { hasLtm, ltmOn, ltmTeamsOn, ltms, ownPlaylistTeams, playlistNameOfId, sharedIdLtmOf } from "../src/events/ltms.js";
import { livingWorldRows } from "../src/events/livingworld.js";
import { sanitizeDatedFlags } from "../src/events/datedflags.js";
import { configureEvents } from "../src/events/events.js";
import { athenaChallengeBundles, getAthenaQuest } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { advanceAthenaObjectives, athenaQuestLogin, grantAthenaQuest, seasonRewardFunctions } from "../src/profiles/athena.js";
import { challengeWeekCount, configureChallenges } from "../src/profiles/challenges.js";
import { buyBattlePass, switchSeason } from "../src/profiles/seasons.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { extraPackBuilds, findRealMoneyOffer } from "../src/store/currency.js";
import { itemShopOffers } from "../src/store/itemshop.js";
import { releasedOn, seasonName, versionOf } from "../src/builds/detect.js";
import { epicPlaylistImageOf } from "../src/services/content/playlistimages.js";
import { textHotfixSection } from "../src/services/fortnite/texthotfix.js";
import { arenaSeasonOf } from "../src/tournaments/arena.js";
import { dedicatedServerToken, send, startBackend, userLogin } from "./helpers.js";
import { authorizationOf, matchmakingClient } from "./matchmaking-client.js";

// Fortnite 14.10 (CL-14312695, Update v14.10, 10 September 2020), Chapter 2 Season 4.
const v1410 = "14312695";
const v1400 = "14211474";
const ltm = (id) => ltms.find((entry) => entry.id === id);

test("14.10 is a build of Chapter 2 Season 4", () => {
  assert.equal(versionOf(v1410), "14.10");
  assert.equal(new Date(releasedOn(v1410)).toISOString().slice(0, 10), "2020-09-10");
  assert.equal(seasonName(14), "Chapter 2 Season 4 (14.00 – 14.50)");
  assert.equal(arenaSeasonOf(v1410), 14);
});

test("14.10 has 14.00's playlists and Spy Games' Infiltration and Knockout, and Marvel Knockout in Duos and Trios is on", () => {
  // 14.10's paks no longer have Air Royale's Duos.
  const { Playlist_Goose_Duos: gone, ...kept } = buildPlaylists[v1400];
  const settings = { matchmakingModes: {} };
  assert.deepEqual(buildPlaylists[v1410], { ...kept, Playlist_Infiltration: [1089, 2, 8, 4],
    Playlist_Cobalt_Squads_P_Respawn: [24524, 16, 4, 4], Playlist_Cobalt_Duos_P_Respawn: [24524, 16, 2, 2] });
  for (const id of ["operationInfiltration", "operationKnockout", "operationKnockoutDuos"]) {
    assert.equal(ltmOn(id, v1410, settings), false, id);
    assert.equal(ltmOn(id, v1410, { matchmakingModes: { [id]: true } }), true, id);
  }
  for (const id of ["marvelKnockoutDuos", "marvelKnockoutTrios", "teamRumbleSeason14", "creative", "partyRoyale"]) assert.equal(ltmOn(id, v1410, settings), true, id);
  for (const id of ["marvelKnockoutSquads", "marvelStandoff", "marvelStandoff12"]) {
    assert.equal(ltmOn(id, v1410, settings), false, id);
    assert.equal(ltmOn(id, v1410, { matchmakingModes: { [id]: true } }), true, id);
  }
  // Any mode a host turns on is offered to every build (events/ltms.js heldLtmOn): only 14.10 has these.
  for (const id of ["marvelKnockoutDuos", "marvelStandoff"]) assert.deepEqual([hasLtm(id, v1410), hasLtm(id, v1400)], [true, false], id);
});

// The names a server starts them by, their PlaylistName and not the asset's (Playlist_Cobalt_HighTower_Trios).
test("the Marvel modes' playlists have 14.10's names, ids and teams, and Epic's tiles", () => {
  const seen = Object.fromEntries(["marvelKnockoutDuos", "marvelKnockoutTrios", "marvelKnockoutSquads", "marvelStandoff", "marvelStandoff12"].map((id) => {
    const { playlistName, playlistId, playlistTeams } = ltm(id);
    assert.match(epicPlaylistImageOf(playlistName, v1410), /Marvel/, id);
    assert.ok(epicPlaylistImageOf(playlistName, v1400), `${id}: a build before it has a picture too (Core-Backend #591)`);
    return [id, [playlistName, playlistId, playlistTeams.maxTeamCount, playlistTeams.maxTeamSize]];
  }));
  assert.deepEqual(seen, {
    marvelKnockoutDuos: ["Playlist_Cobalt_HT_Duos", 1710, 16, 2],
    marvelKnockoutTrios: ["Playlist_Cobalt_HT_Trios", 1709, 16, 3],
    marvelKnockoutSquads: ["Playlist_Cobalt_HT_Squads", 1711, 16, 4],
    marvelStandoff: ["Playlist_Hightower", 280, 2, 16],
    marvelStandoff12: ["Playlist_Hightower_12", 281, 2, 12]
  });
});

const agent = `Fortnite/++Fortnite+Release-14.10-CL-${v1410} Windows/10.0.19045.1.256.64bit`;
const requestsOf = (backend) => async (method, path, token, body) => (await send({ host: "127.0.0.1", port: backend.port, method, path,
  headers: { "User-Agent": agent, "Content-Type": "application/json", ...(token ? { Authorization: `bearer ${token}` } : {}) } }, body ? JSON.stringify(body) : undefined)).body;

// quest_s14_feat_athenarank_match_hightowerltm's row asks for a win and Athena.Playlist.Hightower.
test("a Marvel Standoff win counts for its own feat by the report's playlist name or context tags, not by the id alone", async () => {
  const backend = await startBackend();
  try {
    const as = requestsOf(backend);
    const player = await userLogin(backend.port, "StandoffPlayer");
    const athena = async () => (await as("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/QueryProfile?profileId=athena&rvn=-1`, player.token, {}))
      .profileChanges[0].profile;
    await athena();
    const feat = "quest_s14_feat_athenarank_match_hightowerltm";
    const wins = async () => Object.values((await athena()).items).find(({ templateId }) => templateId.toLowerCase() === `quest:${feat}`)?.attributes[`completion_${feat}_obj0`] ?? 0;
    if (!Object.values((await athena()).items).some(({ templateId }) => templateId.toLowerCase() === `quest:${feat}`)) {
      const session = openSession(createProfileStore(backend.dataDir), player.accountId);
      assert.ok(inBuild(v1410, () => grantAthenaQuest(session.profile("athena"), feat)));
      session.commit();
    }
    const server = await dedicatedServerToken(backend.port);
    const win = (matchId, named) => as("POST", "/fortnite/api/game/v2/battleroyale/recordresults", server, { playlistId: 280, matchId, countWins: true, ...named,
      results: [{ accountId: player.accountId, place: 1, kills: 2, secondsAlive: 900 }] });
    await win("byId", {});
    assert.equal(await wins(), 0, "the id alone is Team Rumble's");
    await win("rumble", { playlistName: "Playlist_Respawn_24" });
    assert.equal(await wins(), 0, "Team Rumble by name");
    await win("byName", { playlistName: "Playlist_Hightower" });
    assert.equal(await wins(), 1, "by the playlist's name");
    await win("byTags", { contextTags: ["Athena.Playlist.Hightower", "Athena.Playlist"] });
    assert.equal(await wins(), 2, "by the context tags");
  } finally {
    await backend.close();
  }
});

async function nextOf(connection, name) {
  let message;
  do message = JSON.parse(await connection.next()); while (message.name !== name);
  return message.payload;
}

test("a region's limit for Team Rumble is Team Rumble's: a second server waits for it and still takes Marvel Standoff", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 100, regionFallback: false });
  const connections = [];
  try {
    const as = requestsOf(backend);
    const configured = await as("POST", "/admin/api/matchmaking/config", undefined, { modes: { marvelStandoff: true }, serverLimits: { NAE: { teamRumbleSeason14: 1 } } });
    assert.equal(configured.serverLimits.NAE.teamRumbleSeason14, 1, "kept");
    const connect = async (path, token) => {
      const connection = await matchmakingClient(backend.port, authorizationOf(await as("GET", path, token)));
      connections.push(connection);
      return connection;
    };
    const host = async (name) => {
      const account = await userLogin(backend.port, name);
      const session = await as("POST", "/fortnite/api/matchmaking/session", account.token, { ownerId: account.accountId, ownerName: name, serverName: name,
        serverAddress: "127.0.0.1", serverPort: 7777, maxPublicPlayers: 100, maxPrivatePlayers: 0, buildUniqueId: v1410, attributes: { GAMEMODE_s: "FORTATHENA", REGION_s: "NAE" } });
      const connection = await connect(`/fortnite/api/game/v2/matchmakingservice/ticket/session/${session.id}?bucketIds=${encodeURIComponent(`${v1410}:0:NAE:**`)}&minPlayers=1&maxPlayers=100`, account.token);
      await nextOf(connection, "Registered");
      return connection;
    };
    const queue = async (name, playlist) => {
      const player = await userLogin(backend.port, name);
      return { ...player, connection: await connect(`/fortnite/api/game/v2/matchmakingservice/ticket/player/${player.accountId}?partyPlayerIds=${player.accountId}`
        + `&bucketId=${v1410}:0:NAE:${playlist}&player.platform=Windows`, player.token) };
    };
    const first = await host("Rumble1");
    const rumble = await queue("RumblePlayer1", "playlist_respawn_24");
    const { matchId } = await nextOf(first, "AssignMatch");
    first.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId, result: "ready" } }));
    await nextOf(rumble.connection, "Play");
    const second = await host("Rumble2");
    await queue("RumblePlayer2", "playlist_respawn_24");
    await new Promise((resolve) => setTimeout(resolve, 400));
    const standoff = await queue("StandoffQueuer", "playlist_hightower");
    assert.deepEqual((await nextOf(second, "AssignMatch")).teams.flat(2), [standoff.accountId]);
  } finally {
    for (const connection of connections) connection.close();
    await backend.close();
  }
});

test("Marvel Standoff has Team Rumble's id and is told from it by name", () => {
  assert.equal(sharedIdLtmOf("playlist_hightower")?.id, "marvelStandoff");
  for (const name of ["Playlist_Respawn_24", "Playlist_Hightower_12", "280", undefined]) assert.equal(sharedIdLtmOf(name), null, String(name));
  assert.equal(playlistNameOfId("playlist_hightower"), "playlist_hightower");
  assert.equal(playlistNameOfId(280)?.toLowerCase(), "playlist_respawn_24");
});

test("Team Rumble has two teams of twenty on 14.00 and of sixteen on 14.10", () => {
  const rumble = ltm("teamRumbleSeason14");
  assert.deepEqual([v1400, v1410].map((build) => ltmTeamsOn(rumble, build).maxTeamSize), [20, 16]);
  assert.deepEqual([v1400, v1410].map((build) => ownPlaylistTeams(280, build).maxTeamSize), [20, 16]);
});

test("14.10 keeps the Loot Sharks' row and names the Marvel landmarks, placeholders in its paks too", () => {
  assert.deepEqual(livingWorldRows(v1410), livingWorldRows(v1400));
  assert.equal(textHotfixSection(v1410), textHotfixSection(v1400));
  for (const name of ["Trask Transport Truck", "Ant Manor", "Panther's Prowl", "The Collection"]) assert.ok(textHotfixSection(v1410).includes(name), name);
});

const withPlayer = (name, run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-1410-"));
  configureEvents({ mode: "auto", seasonStarts: { 14: "2020-08-27" }, datedFlags: sanitizeDatedFlags({}) });
  try {
    inBuild(v1410, () => {
      const session = openSession(createProfileStore(dir), name);
      switchSeason(session);
      run(session, session.profile("athena").profile);
    });
  } finally {
    configureEvents(null);
    configureChallenges(undefined);
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};
const held = (profile) => new Set(Object.values(profile.items).map(({ templateId }) => templateId.toLowerCase()));

test("14.10 plays Season 14 from its own data, with Weeks 3 to 5 and Wolverine's third and fourth finished", () => {
  assert.deepEqual([v1400, v1410].map((build) => dataBuild(build)), [v1400, v1410]);
  assert.deepEqual([v1400, v1410].map((build) => inBuild(build, challengeWeekCount)), [2, 5]);
  withPlayer("weeks1410", (session, profile) => {
    configureChallenges(() => ({ challengesAllUnlocked: true }));
    buyBattlePass(session, seasonRewardFunctions()); // Wolverine's come with it.
    athenaQuestLogin(session);
    const items = held(profile);
    for (const id of ["missionbundle_s14_week_03", "missionbundle_s14_week_05", "questbundle_s14_wasabi_03", "questbundle_s14_wasabi_04"]) assert.ok(items.has(`challengebundle:${id}`), id);
    for (const id of ["missionbundle_s14_week_06", "questbundle_s14_wasabi_05", "questbundle_s14_wasabi_06"]) assert.ok(!items.has(`challengebundle:${id}`), id);
  });
});

test("14.10 adds eight punch cards and thirteen feats", () => {
  const [before, now] = [v1400, v1410].map((build) => inBuild(build, () => ({ bundles: Object.keys(athenaChallengeBundles()),
    feats: ["athenarank_match_hightowerltm", "kill_hightowertapas_hammer_strike", "use_plum_kineticabsorption"].filter((id) => getAthenaQuest(`quest_s14_feat_${id}`)) })));
  assert.deepEqual(now.bundles.filter((id) => /_punchcard_/.test(id) && !before.bundles.includes(id)).map((id) => id.replace("questbundle_s14_punchcard_", "")).sort(),
    ["damage_hightowerhoneydew", "damage_hightowerplum", "damage_hightowertapas", "damage_hightowertomato", "damage_hightowerwasabi", "elim_hardy", "hit_hightowersquash", "hit_hightowervertigo"]);
  assert.deepEqual([before.feats.length, now.feats.length], [0, 3]);
});

test("14.10's shop has the Boundless set from 11 September and Last Forever on the 19th", () => inBuild(v1410, () => {
  const config = { mode: "original", seasonStarts: { 14: "2020-08-27" } };
  const featured = (date) => itemShopOffers(new Date(`${date}T12:00:00Z`), config).BRWeeklyStorefront;
  const set = featured("2020-09-11");
  const named = (title) => set.find((offer) => offer.title === title);
  assert.equal(set.filter(({ templateId, price }) => /^AthenaCharacter:cid_8\d\d_.*_elastic/.test(templateId) && price === 1800).length, 10);
  assert.ok(named("Hunter").itemGrants.some(({ templateId }) => templateId === "AthenaDance:emoji_s14_elastic_spider"));
  assert.deepEqual([named("Hero Gear Bundle").price, named("Hero Gear Bundle").itemGrants.length], [1400, 5]);
  const { BRDailyStorefront: daily } = itemShopOffers(new Date("2020-09-19T12:00:00Z"), config);
  assert.equal(daily.find(({ title }) => title === "Last Forever").price, 500);
  assert.ok(!inBuild(v1400, () => featured("2020-09-11")).some(({ title }) => title === "Hunter"), "14.00 has no such items");
}));

test("the Corrupted Legends Pack sells on 14.10 from 22 September", () => {
  const pack = findRealMoneyOffer("core_bundle_br_corruptedlegends");
  assert.deepEqual(extraPackBuilds(pack, [v1400, v1410]), [v1410]);
  assert.equal(pack.cosmetics.length, 6);
  assert.equal(new Date(pack.sold[0].from).toISOString().slice(0, 10), "2020-09-22");
});

test("14.10's secret Downfall quests, the billboards and the gnomes' stage, are every player's once; 14.00 has none", () => {
  const secret = (profile) => Object.values(profile.items).filter(({ templateId }) => /^quest:athenaquest_df_/i.test(templateId));
  withPlayer("downfall1410", (session, profile) => {
    athenaQuestLogin(session);
    athenaQuestLogin(session);
    assert.deepEqual(secret(profile).map(({ templateId }) => templateId.toLowerCase()).sort(), ["quest:athenaquest_df_bb1", "quest:athenaquest_df_bb2"]);
    advanceAthenaObjectives(session, [{ statName: "quest_df_bb2_obj01", count: 1 }]);
    assert.deepEqual(secret(profile).map(({ attributes }) => attributes.quest_state).sort(), ["Active", "Claimed"]);
  });
  assert.equal(inBuild(v1400, () => getAthenaQuest("athenaquest_df_bb1")) ?? null, null);
});
