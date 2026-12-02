import { test } from "node:test";
import assert from "node:assert/strict";
import { creativeRuntimeOptions, playlistCuratedHub } from "../src/services/links/islands.js";
import { dedicatedServerToken, post, send, startBackend, userLogin } from "./helpers.js";

// The Creative hub's featured island (PongooDev/CoreV2#853): the 10.40+ hotfix's PlaylistCuratedHub, only while the
// admin panel's featured hub is an active published island; otherwise the build's own hub loads.
const v1100 = "9603448";
const v1040 = "9380822";
const v1031 = "8723043";

test("PlaylistCuratedHub carries the admin's active hub island, from 10.40 only", () => {
  const links = { activeFeatured: () => [], get: (code) => (code === "9999-9999-9999" ? { mnemonic: code, active: false } : { mnemonic: code }),
    fileOf: () => process.execPath };
  const settings = { creativeFeaturedHub: "1234-5678-9012" };
  assert.deepEqual(playlistCuratedHub(v1100, links, settings), ['PlaylistCuratedHub=(("Playlist_PlaygroundV2","1234-5678-9012"))']);
  assert.equal(creativeRuntimeOptions(v1040, links, settings).at(-1), 'PlaylistCuratedHub=(("Playlist_PlaygroundV2","1234-5678-9012"))');
  assert.deepEqual(playlistCuratedHub(v1031, links, settings), [], "10.31 has no PlaylistCuratedHub");
  assert.deepEqual(playlistCuratedHub(v1100, links, {}), [], "none set: the build's own hub");
  assert.deepEqual(playlistCuratedHub(v1100, links, { creativeFeaturedHub: "9999-9999-9999" }), [], "a switched-off island isn't sent");
  assert.deepEqual(playlistCuratedHub(v1100, { ...links, fileOf: () => "missing.island" }, settings), [], "an island without its file isn't sent");
  assert.doesNotMatch(creativeRuntimeOptions(v1100, links, {}).join("\n"), /PlaylistCuratedHub/);
});

test("the admin sets a published island as the featured hub, and the 11.00 hotfix carries it", async () => {
  const backend = await startBackend();
  const agent = (version, build) => `Fortnite/++Fortnite+Release-${version}-CL-${build} Windows/10.0.19045.1.256.64bit`;
  const as = (method, url, token, body, version = "11.00", build = v1100) => send({ host: "127.0.0.1", port: backend.port, method, path: url,
    headers: { "User-Agent": agent(version, build), "Content-Type": body === undefined ? "application/json" : typeof body === "string" ? "application/octet-stream" : "application/json",
      ...(token ? { Authorization: `bearer ${token}` } : {}) } }, body === undefined || typeof body === "string" ? body : JSON.stringify(body));
  const hotfix = async (token, version, build) => (await as("GET", "/fortnite/api/cloudstorage/system/DefaultRuntimeOptions.ini", token, undefined, version, build)).body;
  try {
    const player = await userLogin(backend.port, "HubBuilder");
    const profile = await as("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/QueryProfile?profileId=creative&rvn=-1`, player.token, {}, "7.10", "4667333");
    const [plotItemId] = Object.entries(profile.body.profileChanges[0].profile.items).find(([, item]) => item.templateId === "CreativePlot:temperate_medium");
    const server = await dedicatedServerToken(backend.port);
    const file = `/api/dss/v1/creative/islands/personal/${player.accountId}/${plotItemId}.island`;
    assert.equal((await as("POST", `${file}/checkout?pid=server-853&dl=true`, server, "")).status, 204);
    assert.equal((await as("PUT", `${file}?autolock=false`, server, "a community hub")).status, 204);
    const published = await post(backend.port, "/admin/api/creative/publish", undefined, { accountId: player.accountId, plotItemId, title: "Community Hub" });
    assert.equal(published.status, 200, JSON.stringify(published.body));
    const code = published.body.published.mnemonic;

    const before = await post(backend.port, "/admin/api/creative/hub", undefined, { code: "" });
    assert.equal(before.status, 200);
    assert.equal(before.body.hub, null);
    assert.doesNotMatch(await hotfix(player.token), /PlaylistCuratedHub/, "empty by default: the build's own hub");

    assert.equal((await post(backend.port, "/admin/api/creative/hub", undefined, { code: "12345" })).status, 400);
    assert.equal((await post(backend.port, "/admin/api/creative/hub", undefined, { code: "1234-5678-9012" })).status, 400, "only a published island");
    const set = await post(backend.port, "/admin/api/creative/hub", undefined, { code: code.replace(/-/g, "") });
    assert.equal(set.status, 200, JSON.stringify(set.body));
    assert.deepEqual(set.body.hub, { mnemonic: code, title: "Community Hub", active: true });
    assert.match(await hotfix(player.token), new RegExp(`PlaylistCuratedHub=\\(\\("Playlist_PlaygroundV2","${code}"\\)\\)`));
    assert.match(await hotfix(player.token, "10.40", v1040), /PlaylistCuratedHub=/);
    assert.doesNotMatch(await hotfix(player.token, "10.31", v1031), /PlaylistCuratedHub/);

    const cleared = await post(backend.port, "/admin/api/creative/hub", undefined, { code: null });
    assert.equal(cleared.body.hub, null);
    assert.doesNotMatch(await hotfix(player.token), /PlaylistCuratedHub/);
  } finally {
    await backend.close();
  }
});
