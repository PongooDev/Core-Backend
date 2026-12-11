import { test } from "node:test";
import assert from "node:assert/strict";
import { hasLtm, inOriginalWindow, ltmFrontEndPlaylists, ltmOn, ltms } from "../src/events/ltms.js";
import { tutorialRuntimeOptions } from "../src/events/tutorial.js";
import { botModeIds, botModeOf, botsInMode, noBotModes } from "../src/matchmaking/botmodes.js";
import { isPartyOnlyBucket, parseBucket, playlistTeamsOf } from "../src/matchmaking/service.js";
import { epicPlaylistImageOf } from "../src/services/content/playlistimages.js";
import { dedicatedServerToken, post, send, startBackend, userLogin } from "./helpers.js";

// The guided tutorial (PongooDev/CoreV2#912): Playlist_Tutorial_1, complete from 10.20 on.
const v1010 = "7955722", v1020 = "8456527", v1031 = "8723043", v1040 = "9380822", v1111 = "10082788";
const on = { matchmakingModes: { tutorial: true } };
const agent = "Fortnite/++Fortnite+Release-11.11-CL-10082788 Windows/10.0.19045.1.256.64bit";

test("10.20 to 11.11 have the tutorial, off by default and never by Original dates", () => {
  assert.deepEqual([v1010, v1020, v1040, v1111].map((build) => hasLtm("tutorial", build)), [false, true, true, true]);
  for (const build of [v1020, v1111]) {
    assert.equal(ltmOn("tutorial", build, {}), false);
    assert.equal(ltmOn("tutorial", build, on), true);
    assert.equal(ltmOn("tutorial", build, { ...on, ltmOriginalDates: true }), false);
    assert.equal(inOriginalWindow("tutorial", build), false);
    const entry = (settings) => ltmFrontEndPlaylists(build, settings).find(({ name }) => name === "Playlist_Tutorial_1");
    assert.deepEqual([entry({}).enabled, entry(on).enabled, entry(on).ltm.limitedTime], [false, true, false]);
  }
  assert.match(epicPlaylistImageOf("Playlist_Tutorial_1", v1040), /FORT_Tile_Tutorial-1024x512-72a618fa/);
  // No build range gates the mode (owner, 2026-12-11), but the first-run prompt stays on the builds that have it.
  assert.equal(ltmOn("tutorial", v1010, on), true);
  assert.deepEqual(tutorialRuntimeOptions(v1010, on), []);
  assert.equal(ltms.filter(({ playlistId }) => playlistId === 1061).length, 1);
});

test("a tutorial match is one player's, with a server of its own and no player bots", () => {
  const bucket = `${v1111}:0:NAE:playlist_tutorial_1`;
  assert.equal(parseBucket(bucket, v1111).playlistId, 1061);
  assert.equal(isPartyOnlyBucket(bucket, v1111), true);
  assert.equal(isPartyOnlyBucket(`${v1111}:0:NAE:playlist_defaultsolo`, v1111), false);
  assert.deepEqual(playlistTeamsOf(bucket, v1111), { maxTeamCount: 1, maxTeamSize: 1, maxSquadSize: 1 });
  for (const playlist of ["Playlist_Tutorial_1", 1061]) assert.equal(botModeOf(playlist, v1111), "tutorial");
  assert.ok(noBotModes.has("tutorial") && botModeIds.includes("tutorial"));
  assert.equal(botsInMode({ modes: { tutorial: true } }, "tutorial"), false);
});

test("the lobby's first-run prompt is on with the mode, from 10.40", () => {
  assert.deepEqual([v1031, v1040, v1111].map((build) => tutorialRuntimeOptions(build, on)), [[], ["bEnableGuidedTutorial=true"], ["bEnableGuidedTutorial=true"]]);
  assert.deepEqual(tutorialRuntimeOptions(v1111, {}), []);
});

test("the admin's switch puts the tutorial in 11.11's lobby, and a match of it counts for nothing", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "TutorialPlayer");
    const as = (method, path, token, body) => send({ host: "127.0.0.1", port: backend.port, method, path,
      headers: { "User-Agent": agent, "Content-Type": "application/json", Authorization: `bearer ${token}` } }, body ? JSON.stringify(body) : undefined);
    const ini = async (name) => String((await as("GET", `/fortnite/api/cloudstorage/system/${name}`, player.token)).body);
    const ticket = () => as("GET", `/fortnite/api/game/v2/matchmakingservice/ticket/player/${player.accountId}?partyPlayerIds=${player.accountId}`
      + `&bucketId=${encodeURIComponent(`${v1111}:0:NAE:playlist_tutorial_1`)}&player.platform=Windows`, player.token);
    assert.doesNotMatch(await ini("DefaultRuntimeOptions.ini"), /bEnableGuidedTutorial/);
    assert.match(await ini("DefaultGame.ini"), /PlaylistName=Playlist_Tutorial_1, PlaylistAccess=\(bEnabled=false/);
    assert.notEqual((await ticket()).status, 200, "off: refused");

    const saved = await post(backend.port, "/admin/api/matchmaking/config", undefined, { modes: { tutorial: true }, warmupSeconds: 120 });
    assert.equal(saved.status, 200);
    assert.match(await ini("DefaultRuntimeOptions.ini"), /bEnableGuidedTutorial=true/);
    assert.match(await ini("DefaultGame.ini"), /PlaylistName=Playlist_Tutorial_1, PlaylistAccess=\(bEnabled=true/);
    assert.equal((await ticket()).status, 200);

    const server = await dedicatedServerToken(backend.port);
    const warmup = (playlistName) => post(backend.port, "/fortnite/api/game/v2/matchmakingservice/warmup", server, { phase: "Setup", accountIds: [], playlistName });
    assert.equal((await warmup("Playlist_Tutorial_1")).body.warmupSeconds, null, "the game's own warmup");
    assert.deepEqual((await warmup("Playlist_Tutorial_1")).body.botsMode, { id: "tutorial", enabled: false });
    assert.equal((await warmup("Playlist_DefaultSolo")).body.warmupSeconds, 120);

    await as("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/ClientQuestLogin?profileId=athena&rvn=-1`, player.token, {});
    const report = async (playlistId) => (await post(backend.port, "/fortnite/api/game/v2/battleroyale/recordresults", server, { playlistId, matchId: `match${playlistId}`,
      countWins: true, results: [{ accountId: player.accountId, place: 1, kills: 1, secondsAlive: 300 }] })).body.results;
    const [tutorial] = await report(1061);
    assert.deepEqual([tutorial.accountId, tutorial.totalSeasonXpGained, tutorial.levelsGained], [player.accountId, 0, 0]);
    const stats = async () => (await as("GET", `/fortnite/api/statsv2/account/${player.accountId}`, player.token)).body.stats ?? {};
    assert.deepEqual(Object.keys(await stats()), [], "no stats of the tutorial");
    assert.ok((await report(2))[0].totalSeasonXpGained > 0);
    assert.notEqual(Object.keys(await stats()).length, 0);
  } finally {
    await backend.close();
  }
});
