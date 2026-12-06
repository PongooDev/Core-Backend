import { test } from "node:test";
import assert from "node:assert/strict";
import { apolloIntroMode, apolloIntroRuntimeOptions, hasApolloIntro, keepsIntroGamePlayed } from "../src/events/apollointro.js";
import { clientToken, get, post, send, startBackend, userLogin } from "./helpers.js";

// 11.00's (CL-9603448) Chapter 2 intro (events/apollointro.js): the hotfix's bEnableApolloIntro, common_core's
// intro_game_played and SetIntroGamePlayed, and the admin panel's mode and per-account replay.
const v1100 = 9603448;
const agent1100 = "Fortnite/++Fortnite+Release-11.00-CL-9603448 Windows/10.0.19045.1.256.64bit";
const agent1040 = "Fortnite/++Fortnite+Release-10.40-CL-9380822 Windows/10.0.19045.1.256.64bit";

const client = (backend, player, agent) => (command, profileId, rvn = -1) => send({ host: "127.0.0.1", port: backend.port, method: "POST",
  path: `/fortnite/api/game/v2/profile/${player.accountId}/client/${command}?profileId=${profileId}&rvn=${rvn}`,
  headers: { "User-Agent": agent, Authorization: `bearer ${player.token}`, "Content-Type": "application/json", "Content-Length": 2 } }, "{}");

const runtimeOptions = async (backend, agent) => {
  const token = await clientToken(backend.port);
  const res = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/cloudstorage/system/DefaultRuntimeOptions.ini",
    headers: { "User-Agent": agent, Authorization: `bearer ${token}` } });
  return String(res.body ?? "").split("\r\n");
};

test("The intro's switches: 11.00 and 11.01 only, once per account by default, always or off by the admin's mode", () => {
  assert.equal(hasApolloIntro(v1100), true);
  assert.equal(hasApolloIntro(9728272), true);
  assert.equal(hasApolloIntro(9901083), true);
  assert.equal(hasApolloIntro(10082788), true);
  assert.equal(hasApolloIntro(10297577), true);
  assert.equal(hasApolloIntro(10481509), true);
  assert.equal(hasApolloIntro(9380822), false);
  assert.deepEqual(apolloIntroRuntimeOptions(9380822, {}), []);
  assert.deepEqual(apolloIntroRuntimeOptions(v1100, {}), ["bEnableApolloIntro=true"]);
  assert.deepEqual(apolloIntroRuntimeOptions(v1100, { chapterTwoIntro: "always" }), ["bEnableApolloIntro=true"]);
  assert.deepEqual(apolloIntroRuntimeOptions(v1100, { chapterTwoIntro: "off" }), ["bEnableApolloIntro=false"]);
  assert.equal(apolloIntroMode({ chapterTwoIntro: "nonsense" }), "once");
  assert.equal(keepsIntroGamePlayed({ chapterTwoIntro: "once" }), true);
  assert.equal(keepsIntroGamePlayed({ chapterTwoIntro: "always" }), false);
});

test("11.00's hotfix turns the intro on, and the admin's Off turns it off; 10.40's has no line for it", async () => {
  const backend = await startBackend();
  try {
    assert.ok((await runtimeOptions(backend, agent1100)).includes("bEnableApolloIntro=true"));
    assert.equal((await runtimeOptions(backend, agent1040)).some((line) => line.startsWith("bEnableApolloIntro")), false);
    assert.equal((await post(backend.port, "/admin/api/settings", undefined, { chapterTwoIntro: "off" })).status, 200);
    assert.ok((await runtimeOptions(backend, agent1100)).includes("bEnableApolloIntro=false"));
  } finally {
    backend.close();
  }
});

test("SetIntroGamePlayed marks common_core's intro_game_played once; the admin's replay clears it", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "ApolloIntro");
    const mcp = client(backend, player, agent1100);
    const attributesOf = async (profileId) => (await mcp("QueryProfile", profileId)).body.profileChanges[0].profile.stats.attributes;
    assert.equal((await attributesOf("common_core")).intro_game_played, undefined, "a new account hasn't seen it: the intro plays");

    const before = await mcp("QueryProfile", "common_core");
    const played = await mcp("SetIntroGamePlayed", "common_core", before.body.profileRevision);
    assert.equal(played.status, 200, JSON.stringify(played.body));
    assert.deepEqual(played.body.profileChanges, [{ changeType: "statModified", name: "intro_game_played", value: true }]);
    assert.equal((await attributesOf("common_core")).intro_game_played, true);
    assert.equal((await attributesOf("campaign")).intro_game_played, undefined, "common_core's stat, not campaign's");

    const again = await mcp("SetIntroGamePlayed", "common_core", played.body.profileRevision);
    assert.deepEqual(again.body.profileChanges, []);

    assert.equal((await get(backend.port, `/admin/api/accounts/${player.accountId}`)).body.chapterTwoIntroPlayed, true);
    const reset = await post(backend.port, `/admin/api/accounts/${player.accountId}/chapter-two-intro/reset`, undefined, {});
    assert.equal(reset.status, 200);
    assert.equal(reset.body.chapterTwoIntroPlayed, false);
    assert.equal((await attributesOf("common_core")).intro_game_played, false);
  } finally {
    backend.close();
  }
});

test("With the intro on every launch, common_core never says it was seen and SetIntroGamePlayed keeps nothing", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "ApolloAlways");
    const mcp = client(backend, player, agent1100);
    await mcp("SetIntroGamePlayed", "common_core");
    assert.equal((await post(backend.port, "/admin/api/settings", undefined, { chapterTwoIntro: "always" })).status, 200);
    const query = await mcp("QueryProfile", "common_core");
    assert.equal(query.body.profileChanges[0].profile.stats.attributes.intro_game_played, undefined);
    const played = await mcp("SetIntroGamePlayed", "common_core", query.body.profileRevision);
    assert.deepEqual(played.body.profileChanges, []);
  } finally {
    backend.close();
  }
});
