import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { isKnownProfile } from "../src/profiles/ids.js";
import { clientToken, dedicatedServerToken, send, startBackend, userLogin } from "./helpers.js";

// 13.00's (CL-13649278) collections profile (profiles/ids.js): its lobby load sends QueryProfile?profileId=collections.
const v1300 = "13649278";
const v1261 = "13498980";
const agentOf = (build, version) => `Fortnite/++Fortnite+Release-${version}-CL-${build} Windows/10.0.26100.1.256.64bit`;
const query = (port, player, rvn = -1, agent = agentOf(v1300, "13.00")) => send({
  host: "127.0.0.1", port, method: "POST",
  path: `/fortnite/api/game/v2/profile/${player.accountId}/client/QueryProfile?profileId=collections&rvn=${rvn}`,
  headers: { "User-Agent": agent, Authorization: `bearer ${player.token}`, "Content-Type": "application/json" }
}, "{}");
const profileFile = (backend, player) => path.join(backend.dataDir, "accounts", player.accountId, "profiles", "collections.json");

test("collections is a profile from 13.00 on, and no earlier build's", () => {
  assert.equal(inBuild(v1300, () => isKnownProfile("collections")), true);
  assert.equal(inBuild(v1261, () => isKnownProfile("collections")), false, "12.61 never asks for it");
  assert.equal(inBuild("3532353", () => isKnownProfile("collections")), false);
  assert.equal(inBuild(v1300, () => isKnownProfile("athena")), true, "13.00's other profiles are as they were");
  assert.equal(inBuild(v1300, () => isKnownProfile("creative")), true);
});

test("a 13.00 lobby's first collections query makes the account's empty profile, then answers by revision", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Fisher1300");
    const first = await query(backend.port, player);
    assert.equal(first.status, 200);
    assert.equal(first.body.profileId, "collections");
    assert.equal(first.body.profileRevision, 1);
    assert.equal(first.body.profileCommandRevision, 0);
    const [change] = first.body.profileChanges;
    assert.equal(change.changeType, "fullProfileUpdate");
    assert.deepEqual(change.profile.items, {}, "an account that has caught nothing has an empty collection");
    assert.deepEqual(change.profile.stats.attributes, {});
    assert.ok(fs.existsSync(profileFile(backend, player)), "kept like the account's other profiles");

    const again = await query(backend.port, player, first.body.profileCommandRevision);
    assert.equal(again.status, 200);
    assert.equal(again.body.profileRevision, 1);
    assert.deepEqual(again.body.profileChanges, [], "a client at the profile's revision gets no changes");
  } finally {
    backend.close();
  }
});

test("13.00's collections query answers the fish the account's profile holds", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Angler1300");
    const first = await query(backend.port, player);
    assert.equal(first.status, 200);
    // A collected fish as UFortMcpCollectionBase keeps it: templateId "CollectableFish:<key>", collected entries
    // FFortMcpCollectedItemProperties {variantTag, contextTags, properties} with the record's length.
    const file = profileFile(backend, player);
    const stored = JSON.parse(fs.readFileSync(file, "utf8"));
    const fish = {
      templateId: "CollectableFish:Fish_FlopperPurple",
      attributes: { collected: [{ variantTag: "Item.Variant.Fish.Purple", contextTags: [], properties: { length: 31.5 } }] },
      quantity: 1
    };
    stored.items["2b7a3cf0-5d1e-4c1b-9f3e-0a6d2c8e4f11"] = fish;
    stored.rvn += 1;
    stored.commandRevision += 1;
    fs.writeFileSync(file, JSON.stringify(stored));
    const later = new Date(Date.now() + 5000);
    fs.utimesSync(file, later, later);

    const behind = await query(backend.port, player, first.body.profileCommandRevision);
    assert.equal(behind.status, 200);
    assert.equal(behind.body.profileRevision, 2);
    const [change] = behind.body.profileChanges;
    assert.equal(change.changeType, "fullProfileUpdate", "a client behind the profile gets it whole");
    assert.deepEqual(Object.values(change.profile.items), [fish]);

    const current = await query(backend.port, player, behind.body.profileCommandRevision);
    assert.deepEqual(current.body.profileChanges, []);
  } finally {
    backend.close();
  }
});

test("12.61's request for a collections profile is still refused, and makes none", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Fisher1261");
    const answer = await query(backend.port, player, -1, agentOf(v1261, "12.61"));
    assert.equal(answer.status, 400);
    assert.equal(answer.body.errorCode, "errors.com.epicgames.modules.profiles.invalid_profile_id");
    assert.ok(!fs.existsSync(profileFile(backend, player)));
  } finally {
    backend.close();
  }
});

// 14.00's (CL-14211474) Fishing Collection: the gameserver's catches (profiles/collections.js).
const v1400 = "14211474";
const agent1400 = agentOf(v1400, "14.00");
const command = (port, token, accountId, route, name, body, agent = agent1400) => send({
  host: "127.0.0.1", port, method: "POST", path: `/fortnite/api/game/v2/profile/${accountId}/${route}/${name}?profileId=collections&rvn=-1`,
  headers: { "User-Agent": agent, Authorization: `bearer ${token}`, "Content-Type": "application/json" }
}, JSON.stringify(body));
const caught = (species, variant, length, more = {}) => ({ category: `CollectableFish:${species}`, variant: `Fish.${species}.${variant}`, contextTags: ["Athena.Location.POI.LazyLake"],
  properties: { weight: 3, length }, count: 1, ...more });
const itemsOf = (answer) => Object.values(answer.body.profileChanges[0].profile.items);

test("a match's catches fill the player's collection: one item a species, the longest of each kind, every catch counted", async () => {
  const backend = await startBackend();
  try {
    const { port } = backend;
    const player = await userLogin(port, "Angler1400");
    const server = await dedicatedServerToken(port);
    const catches = (items, token = server) => command(port, token, player.accountId, "dedicated_server", "BulkUpdateCollections", { items });
    const collection = async (agent) => itemsOf(await query(port, player, -1, agent ?? agent1400));

    assert.equal((await catches([caught("Flopper", "Orange", 41.2, { seenState: "NewlyCollected" }), caught("Flopper", "Green", 30), caught("KevFish", "Drift", 55.5)])).status, 200);
    let held = await collection();
    assert.deepEqual(held.map(({ templateId, attributes }) => [templateId, attributes.collected.length]), [["CollectableFish:Flopper", 2], ["CollectableFish:KevFish", 1]]);
    assert.deepEqual(held[0].attributes.collected[0], { variantTag: "Fish.Flopper.Orange", contextTags: ["Athena.Location.POI.LazyLake"], properties: { length: 41.2, weight: 3 },
      seenState: "NewlyCollected", count: 1 });

    // A shorter one counts and leaves the best; a longer one is the new best, by AddToCollection too. The tag's case doesn't matter.
    await catches([caught("flopper", "orange", 35, { count: 2 })]);
    await command(port, server, player.accountId, "dedicated_server", "AddToCollection", caught("Flopper", "Green", 44.4, { contextTags: ["B"] }));
    held = await collection();
    const [orange, green] = held[0].attributes.collected;
    assert.deepEqual([held.length, orange.variantTag, orange.properties.length, orange.count], [2, "Fish.Flopper.Orange", 41.2, 3]);
    assert.deepEqual([green.properties.length, green.contextTags, green.seenState, green.count], [44.4, ["B"], "NewBest", 2]);

    // A kind only looked at in the match: its state alone; one never caught stays unknown.
    await catches([caught("Flopper", "Green", 60, { count: 0, seenState: "Collected" }), caught("Flopper", "Purple", 60, { count: 0, seenState: "Collected" })]);
    held = await collection();
    assert.deepEqual(held[0].attributes.collected[1], { ...green, seenState: "Collected" });
    assert.equal(held[0].attributes.collected.length, 2);

    // What isn't a catch is left out, the others of the request count.
    const odd = await catches([null, { category: "CollectableFish:Flopper" }, caught("Flopper", "Blue", -1), caught("Flopper", "Blue", 1e9),
      caught("Flopper", "Blue", 40, { count: 1.5 }), caught("Flopper", "x".repeat(200), 40), { ...caught("Flopper", "Blue", 40), category: "Token:Flopper" }, { ...caught("Flopper", "Blue", 40), category: "CollectableFish:KevFish" }, caught("Flopper", "Blue", 40)]);
    assert.equal(odd.status, 200);
    held = await collection();
    assert.deepEqual([held.length, held[0].attributes.collected.length], [2, 3]);

    // Only a gameserver records a catch.
    assert.notEqual((await catches([caught("Flopper", "Orange", 60)], player.token)).status, 200);
    assert.equal((await command(port, player.token, player.accountId, "client", "BulkUpdateCollections", { items: [caught("Flopper", "Orange", 60)] })).status, 400);
    // The server reads the collection at the match's start.
    const read = await command(port, server, player.accountId, "dedicated_server", "QueryProfile", {});
    assert.deepEqual(itemsOf(read), await collection());

    // Season 3's 13.40 has a collection of its own, empty; Season 4's waits.
    const agent1340 = agentOf("14113327", "13.40");
    assert.deepEqual(await collection(agent1340), []);
    await command(port, server, player.accountId, "dedicated_server", "BulkUpdateCollections", { items: [caught("Flopper", "Orange", 50)] }, agent1340);
    assert.equal((await collection(agent1340)).length, 1);
    assert.deepEqual(await collection(), held);
  } finally {
    backend.close();
  }
});

test("the gameserver's own requests name no build (User-Agent \"Core V2\"): a catch goes to the season of the match", async () => {
  const backend = await startBackend();
  try {
    const { port } = backend;
    const dedicated = await dedicatedServerToken(port);
    const host = async (name, agent, player) => {
      const server = await userLogin(port, name);
      const post = async (route, body) => (await send({ host: "127.0.0.1", port, method: "POST", path: `/fortnite/api/matchmaking/session${route}`,
        headers: { "User-Agent": agent, Authorization: `bearer ${server.token}`, "Content-Type": "application/json" } }, JSON.stringify(body))).body;
      const { id } = await post("", { ownerId: server.accountId, ownerName: name, serverName: name, serverAddress: "127.0.0.1", serverPort: 7777,
        maxPublicPlayers: 100, maxPrivatePlayers: 0, buildUniqueId: "1", attributes: { GAMEMODE_s: "FORTATHENA", REGION_s: "NA" } });
      await post(`/${id}/players`, { publicPlayers: [player.accountId], privatePlayers: [] });
    };
    const report = async (player, more = {}) => (await command(port, dedicated, player.accountId, "dedicated_server", "BulkUpdateCollections",
      { items: [caught("Flopper", "Orange", 41)], ...more }, "Core V2")).status;
    const seen = async (player, agent) => itemsOf(await query(port, player, -1, agent)).flatMap(({ attributes }) => attributes.collected.map(({ variantTag, seenState }) => [variantTag, seenState]));
    const agent1340 = agentOf("14113327", "13.40");

    // In a 14.00 match, the client's last question a 13.40 one.
    const player = await userLogin(port, "Moves1400");
    await host("CoreServer1", agent1400, player);
    await query(port, player, -1, agent1340);
    assert.equal(await report(player), 200);
    assert.deepEqual(await seen(player, agent1340), []);
    assert.deepEqual(await seen(player, agent1400), [["Fish.Flopper.Orange", "NewlyCollected"]]);
    const read = await command(port, dedicated, player.accountId, "dedicated_server", "QueryProfile", {}, "Core V2");
    assert.equal(itemsOf(read).length, 1);

    // A build the report names goes before the session's.
    assert.equal(await report(player, { build: 14113327 }), 200);
    assert.equal((await seen(player, agent1340)).length, 1);

    // The request as CoreV2 writes it (UFortControllerComponent_Collections::FlushPending, Core/Private/BackendRequest.cpp).
    const angler = await userLogin(port, "Reported1400");
    const sent = await send({ host: "127.0.0.1", port, method: "POST", path: `/fortnite/api/game/v2/profile/${angler.accountId}/dedicated_server/BulkUpdateCollections?profileId=collections&rvn=-1`,
      headers: { "User-Agent": "Core V2", "Content-Type": "application/json", Authorization: `bearer ${dedicated}` } },
    '{"build":14211474,"items":[{"category":"CollectableFish:Flopper","variant":"Fish.Flopper.Orange","contextTags":["Athena.Location.POI.LazyLake"],"properties":{"length":41.200,"weight":3.000},"count":2},'
      + '{"category":"CollectableFish:KevFish","variant":"Fish.KevFish.Drift","contextTags":[],"properties":{"length":55.512,"weight":0.000},"count":1,"seenState":"Collected"}]}');
    assert.equal(sent.status, 200);
    assert.deepEqual(itemsOf(await query(port, angler, -1, agent1400)).map(({ templateId, attributes }) => [templateId, attributes.collected]), [
      ["CollectableFish:Flopper", [{ variantTag: "Fish.Flopper.Orange", contextTags: ["Athena.Location.POI.LazyLake"], properties: { length: 41.2, weight: 3 }, seenState: "NewlyCollected", count: 2 }]],
      ["CollectableFish:KevFish", [{ variantTag: "Fish.KevFish.Drift", contextTags: [], properties: { length: 55.512 }, seenState: "Collected", count: 1 }]]]);

    // Neither known, or a match of a build without the profile: left out, and no profile made.
    const stray = await userLogin(port, "NoMatch1400");
    assert.equal(await report(stray), 400);
    const older = await userLogin(port, "Older1261");
    await host("CoreServer2", agentOf(v1261, "12.61"), older);
    assert.equal(await report(older), 400);
    for (const none of [stray, older]) assert.ok(!fs.existsSync(profileFile(backend, none)));
  } finally {
    backend.close();
  }
});

test("the friends' bests of the 14.00 screen are the longest of each kind, in thousandths, of the season asked for", async () => {
  const backend = await startBackend();
  try {
    const { port } = backend;
    const [player, friend] = [await userLogin(port, "Asks1400"), await userLogin(port, "Fishes1400")];
    const server = await dedicatedServerToken(port);
    await command(port, server, friend.accountId, "dedicated_server", "BulkUpdateCollections", { items: [caught("Flopper", "Orange", 41.234)] });
    const stats = ["br_collection_fish_Flopper_Orange_length_s14", "br_collection_fish_flopper_orange_length_s13", "br_collection_fish_Flopper_Green_length_s14"];
    const answer = await send({ host: "127.0.0.1", port, method: "POST", path: "/statsproxy/api/statsv2/query",
      headers: { "User-Agent": agent1400, Authorization: `bearer ${player.token}`, "Content-Type": "application/json" } }, JSON.stringify({ owners: [player.accountId, friend.accountId], stats }));
    assert.equal(answer.status, 200);
    assert.deepEqual(answer.body.map((owner) => owner.stats), [{}, { [stats[0]]: 41234 }]);
    assert.ok(!fs.existsSync(profileFile(backend, player)), "asking makes no profile");
  } finally {
    backend.close();
  }
});

// PongooDev/CoreV2#1237: from 14.00 the popup of a caught fish waits for the friends' bests, which a client without a friend asks for only once.
test("the 14.x hotfix has an account without a friend skip the friends' bests its catch popup waits for (CoreV2#1237)", async () => {
  const backend = await startBackend();
  try {
    const [one, two] = [await userLogin(backend.port, "LoneFisher"), await userLogin(backend.port, "FishingFriend")];
    const as = (player, method, url, agent = agentOf("14550713", "14.40")) => send({ host: "127.0.0.1", port: backend.port, method, path: url,
      headers: { "User-Agent": agent, Authorization: `bearer ${player.token}`, "Content-Type": "application/json" } });
    const file = "/fortnite/api/cloudstorage/system/DefaultRuntimeOptions.ini";
    const lines = async (player, agent) => String((await as(player, "GET", file, agent)).body).split("\r\n").filter((line) => line.startsWith("bDisableCollectionStatsDownload"));
    const listedHash = async (player) => (await as(player, "GET", "/fortnite/api/cloudstorage/system")).body
      .find(({ filename }) => filename === "DefaultRuntimeOptions.ini").hash;

    assert.deepEqual(await lines({ token: await clientToken(backend.port) }), ["bDisableCollectionStatsDownload=true"], "before the login");
    assert.deepEqual(await lines(one), ["bDisableCollectionStatsDownload=true"]);
    assert.deepEqual(await lines(one, agentOf("14211474", "14.00")), ["bDisableCollectionStatsDownload=true"]);
    assert.deepEqual(await lines(one, agentOf("13649278", "13.00")), [], "earlier builds' file is as it was");
    const alone = await listedHash(one);

    const befriend = (from, to) => as(from, "POST", `/friends/api/public/friends/${from.accountId}/${to.accountId}`);
    await befriend(one, two);
    assert.deepEqual(await lines(one), ["bDisableCollectionStatsDownload=true"], "a request isn't a friend yet");
    await befriend(two, one);
    assert.deepEqual(await lines(one), ["bDisableCollectionStatsDownload=false"]);
    assert.deepEqual(await lines(two), ["bDisableCollectionStatsDownload=false"]);
    assert.notEqual(await listedHash(one), alone, "listed anew, so the client's next check takes it");

    await as(one, "DELETE", `/friends/api/public/friends/${one.accountId}/${two.accountId}`);
    assert.deepEqual(await lines(one), ["bDisableCollectionStatsDownload=true"]);
  } finally {
    backend.close();
  }
});
