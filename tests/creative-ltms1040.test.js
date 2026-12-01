import { test } from "node:test";
import assert from "node:assert/strict";
import { creativeIslandLtms1040, hasLtm, ltmFrontEndPlaylists, ltmOn } from "../src/events/ltms.js";
import { isPartyOnlyBucket, playlistTeamsOf } from "../src/matchmaking/service.js";
import { creativeRuntimeOptions } from "../src/services/links/islands.js";
import { dedicatedServerToken, post, send, startBackend, userLogin } from "./helpers.js";

// 10.40's Creative play-only playlists (Core-Backend #466): each loads a creator's island by the code the hotfix's
// PlaylistCuratedContent gives its playlist (10.40 0xffff800893DE5670), so it is offered only with an admin's island.
const v1040 = "9380822";
const v1031 = "8723043";
const zoneWars = "creativeZoneWarsColosseum";
const zoneWarsPlaylist = "Playlist_Creative_ZebraWallet_A";
const withCode = (extra = {}) => ({ creativeLtmIslands: { [zoneWarsPlaylist]: ["1234-5678-9012"] }, ...extra });

test("10.40's Creative island modes are 10.40's only, and on only with an island code", () => {
  assert.equal(creativeIslandLtms1040.length, 43);
  assert.ok(creativeIslandLtms1040.every((ltm) => ltm.playlistId === 35 && ltm.creativeIsland && !ltm.defaultOn));
  assert.equal(hasLtm(zoneWars, v1040), true);
  assert.equal(hasLtm(zoneWars, v1031), false, "10.31 is unchanged");
  const now = new Date();
  assert.equal(ltmOn(zoneWars, v1040, { matchmakingModes: { [zoneWars]: true } }, now), false, "no island, not offered");
  assert.equal(ltmOn(zoneWars, v1040, { allGameModes: true }, now), false, "not even with All game modes");
  assert.equal(ltmOn(zoneWars, v1040, withCode(), now), false, "off by default");
  assert.equal(ltmOn(zoneWars, v1040, withCode({ matchmakingModes: { [zoneWars]: true } }), now), true);
  assert.equal(ltmOn(zoneWars, v1040, withCode({ allGameModes: true }), now), true);
  // The lobby lists it only while it is on.
  const listed = (settings) => ltmFrontEndPlaylists(v1040, settings, now).some((entry) => entry.name === zoneWarsPlaylist);
  assert.equal(listed({}), false);
  assert.equal(listed(withCode({ matchmakingModes: { [zoneWars]: true } })), true);
});

test("a Creative island mode's match has its own asset's teams and isn't party-only", () => {
  assert.deepEqual(playlistTeamsOf(`${v1040}:0:NAE:playlist_creative_zebrawallet_a2`, v1040), { maxTeamCount: 16, maxTeamSize: 1, maxSquadSize: 1 });
  assert.deepEqual(playlistTeamsOf(`${v1040}:0:NAE:playlist_creative_squad_battle_32_a`, v1040), { maxTeamCount: 8, maxTeamSize: 4, maxSquadSize: 4 });
  assert.equal(isPartyOnlyBucket(`${v1040}:0:NAE:playlist_creative_zebrawallet_a`, v1040), false);
  assert.equal(isPartyOnlyBucket(`${v1040}:0:NAE:playlist_playgroundv2`, v1040), true, "Creative stays its party's");
  assert.equal(isPartyOnlyBucket(`${v1040}:0:NAE:playlist_playground`, v1040), true, "Playground stays its party's");
});

test("the hotfix gives each Creative island mode its active codes (PlaylistCuratedContent), on 10.40 only", () => {
  const links = { activeFeatured: () => [], get: (code) => (code === "9999-9999-9999" ? { mnemonic: code, active: false } : { mnemonic: code }),
    fileOf: () => process.execPath };
  const settings = { creativeLtmIslands: { [zoneWarsPlaylist]: ["1234-5678-9012"],
    Playlist_Creative_ZebraWallet_Random: ["1111-2222-3333", "9999-9999-9999", "4444-5555-6666"] } };
  assert.equal(creativeRuntimeOptions(v1040, links, settings).at(-1),
    'PlaylistCuratedContent=(("Playlist_Creative_ZebraWallet_A",(CuratedLinkCodes=("1234-5678-9012"))),'
    + '("Playlist_Creative_ZebraWallet_Random",(CuratedLinkCodes=("1111-2222-3333","4444-5555-6666"))))');
  assert.equal(creativeRuntimeOptions(v1040, links, {}).at(-1), "PlaylistCuratedContent=()", "a removed code leaves the map");
  assert.doesNotMatch(creativeRuntimeOptions(v1031, links, settings).join("\n"), /PlaylistCuratedContent/);
});

test("the admin sets a published island for a Creative island mode, and the 10.40 hotfix carries it", async () => {
  const backend = await startBackend();
  const agent = (version, build) => `Fortnite/++Fortnite+Release-${version}-CL-${build} Windows/10.0.19045.1.256.64bit`;
  const as = (method, url, token, body, version = "10.40", build = v1040) => send({ host: "127.0.0.1", port: backend.port, method, path: url,
    headers: { "User-Agent": agent(version, build), "Content-Type": body === undefined ? "application/json" : typeof body === "string" ? "application/octet-stream" : "application/json",
      ...(token ? { Authorization: `bearer ${token}` } : {}) } }, body === undefined || typeof body === "string" ? body : JSON.stringify(body));
  try {
    const player = await userLogin(backend.port, "ZoneWarsHost");
    const profile = await as("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/QueryProfile?profileId=creative&rvn=-1`, player.token, {}, "7.10", "4667333");
    const [plotItemId] = Object.entries(profile.body.profileChanges[0].profile.items).find(([, item]) => item.templateId === "CreativePlot:temperate_medium");
    const server = await dedicatedServerToken(backend.port);
    const file = `/api/dss/v1/creative/islands/personal/${player.accountId}/${plotItemId}.island`;
    assert.equal((await as("POST", `${file}/checkout?pid=server-466&dl=true`, server, "")).status, 204);
    assert.equal((await as("PUT", `${file}?autolock=false`, server, "imported zone wars")).status, 204);
    const published = await post(backend.port, "/admin/api/creative/publish", undefined, { accountId: player.accountId, plotItemId, title: "Zone Wars Colosseum" });
    assert.equal(published.status, 200, JSON.stringify(published.body));
    const code = published.body.published.mnemonic;

    assert.equal((await post(backend.port, "/admin/api/creative/ltm-islands", undefined, { playlistName: "Playlist_DefaultSolo", codes: [code] })).status, 400);
    assert.equal((await post(backend.port, "/admin/api/creative/ltm-islands", undefined, { playlistName: zoneWarsPlaylist, codes: ["1234-5678-9012"] })).status, 400,
      "only a published island");
    const set = await post(backend.port, "/admin/api/creative/ltm-islands", undefined, { playlistName: zoneWarsPlaylist, codes: [code.replace(/-/g, "")] });
    assert.equal(set.status, 200, JSON.stringify(set.body));
    const row = set.body.ltmIslands.find((ltm) => ltm.playlistName === zoneWarsPlaylist);
    assert.deepEqual(row.codes, [{ mnemonic: code, title: "Zone Wars Colosseum", active: true }]);

    const hotfix = await as("GET", "/fortnite/api/cloudstorage/system/DefaultRuntimeOptions.ini", player.token);
    assert.match(hotfix.body, new RegExp(`PlaylistCuratedContent=\\(\\("${zoneWarsPlaylist}",\\(CuratedLinkCodes=\\("${code}"\\)\\)\\)\\)`));
    const hotfix1031 = await as("GET", "/fortnite/api/cloudstorage/system/DefaultRuntimeOptions.ini", player.token, undefined, "10.31", v1031);
    assert.doesNotMatch(hotfix1031.body, /PlaylistCuratedContent/);

    const cleared = await post(backend.port, "/admin/api/creative/ltm-islands", undefined, { playlistName: zoneWarsPlaylist, codes: [] });
    assert.deepEqual(cleared.body.ltmIslands.find((ltm) => ltm.playlistName === zoneWarsPlaylist).codes, []);
    assert.match((await as("GET", "/fortnite/api/cloudstorage/system/DefaultRuntimeOptions.ini", player.token)).body, /PlaylistCuratedContent=\(\)/);
  } finally {
    await backend.close();
  }
});
