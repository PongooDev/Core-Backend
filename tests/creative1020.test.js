import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { createdPlotType, createNewIslandFromLinkCode, playerPlotType } from "../src/profiles/creative.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { islandFileOf, islandInfoFile, readIslandInfo, storePublishedCopy } from "../src/services/dss/dss.js";
import { dedicatedServerToken, send, startBackend, userLogin } from "./helpers.js";

// Update v10.20's (CL-8456527) Creative: the Arid Island (Pandora_Large), the Island Select's Duplicate button
// (DuplicateIsland, CreateNewIslandFromLinkCode) and CreateNewIsland's title.
const v1020 = "8456527";
const v1010 = "7955722";
const agent1020 = "Fortnite/++Fortnite+Release-10.20-CL-8456527 Windows/10.0.19045.1.256.64bit";
const as = (port, token, method, url, { body, headers = {} } = {}) => send({ host: "127.0.0.1", port, method, path: url,
  headers: { "User-Agent": agent1020, ...(token ? { Authorization: `bearer ${token}` } : {}), ...headers } }, body);
const mcp = (port, { token, accountId }, command, body = {}, route = "client") => as(port, token, "POST",
  `/fortnite/api/game/v2/profile/${accountId}/${route}/${command}?profileId=creative&rvn=-1`,
  { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } });
const profileOf = (response) => (response.body.profileChanges ?? []).find((change) => change.changeType === "fullProfileUpdate")?.profile;
const queryCreative = async (port, player) => profileOf(await mcp(port, player, "QueryProfile"));
const serverOf = async (port, player) => ({ token: await dedicatedServerToken(port), accountId: player.accountId });

test("the Arid Island is 10.20's (Pandora_Large), made with the Island Select's Create; 10.10 hasn't it", () => {
  assert.equal(playerPlotType("CreativePlot:Pandora_Large")?.name, "Arid Island");
  assert.ok(createdPlotType("CreativePlot:pandora_large", v1020));
  assert.equal(createdPlotType("CreativePlot:pandora_large", v1010), null);
  assert.ok(createdPlotType("/Game/Playgrounds/Items/Plots/Desert_Large.Desert_Large", v1020), "a link's islandType path");
});

test("10.20's CreateNewIsland takes a title; DuplicateIsland copies an island's type, save and description under the new title", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Duplicate1020");
    const [sourceId] = Object.keys((await queryCreative(backend.port, player)).items);
    const server = await serverOf(backend.port, player);

    const made = await mcp(backend.port, server, "CreateNewIsland", { templateId: "CreativePlot:pandora_large", locale: "en", title: "Canyon Run" }, "dedicated_server");
    assert.equal(made.status, 200, JSON.stringify(made.body));
    const arid = Object.values((await queryCreative(backend.port, player)).items).find((item) => item.templateId === "CreativePlot:pandora_large");
    assert.deepEqual([arid.attributes.islandIndex, arid.attributes.title, arid.attributes.locale], [1, "Canyon Run", "en"]);

    const meta = await mcp(backend.port, server, "SetCreativePlotMetadata", { plotItemId: sourceId, locale: "en", title: "Box Fights",
      tagline: "", descriptionTags: ["Boxfight"], youtubeVideoId: "", introduction: "Build and fight" }, "dedicated_server");
    assert.equal(meta.status, 200, JSON.stringify(meta.body));
    const owner = player.accountId;
    const sourceFile = islandFileOf(backend.dataDir, { owner, plotItemId: sourceId });
    fs.mkdirSync(path.dirname(sourceFile), { recursive: true });
    fs.writeFileSync(sourceFile, "island record");
    fs.writeFileSync(islandInfoFile(backend.dataDir, { owner, plotItemId: sourceId }), JSON.stringify({ meta: { flags: "1" }, build: v1020 }));

    const duplicated = await mcp(backend.port, server, "DuplicateIsland", { islandId: sourceId, locale: "en", newTitle: "Box Fights 2" }, "dedicated_server");
    assert.equal(duplicated.status, 200, JSON.stringify(duplicated.body));
    const items = (await queryCreative(backend.port, player)).items;
    const [copyId, copy] = Object.entries(items).find(([id, item]) => id !== sourceId && item.templateId === "CreativePlot:temperate_medium");
    assert.deepEqual([copy.attributes.islandIndex, copy.attributes.title, copy.attributes.introduction], [2, "Box Fights 2", "Build and fight"]);
    assert.deepEqual(copy.attributes.descriptionTags, ["Boxfight"]);
    assert.ok(!Number.isNaN(Date.parse(copy.attributes.last_used_date)), "the copy is the most recently used: the Island Select loads it");
    assert.equal(fs.readFileSync(islandFileOf(backend.dataDir, { owner, plotItemId: copyId }), "utf8"), "island record");
    const info = readIslandInfo(backend.dataDir, { owner, plotItemId: copyId });
    assert.deepEqual([info.meta, info.build, info.copiedFrom.plotItemId], [{ flags: "1" }, v1020, sourceId]);

    const missing = await mcp(backend.port, server, "DuplicateIsland", { islandId: "nope", newTitle: "x" }, "dedicated_server");
    assert.deepEqual([missing.status, missing.body.errorCode], [400, "errors.com.epicgames.fortnite.item_not_found"]);
    assert.equal((await mcp(backend.port, player, "DuplicateIsland", { islandId: sourceId })).status, 400, "a server's command");
  } finally {
    await backend.close();
  }
});

test("CreateNewIslandFromLinkCode makes an island of the code's type with a copy of the version it serves", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-islands1020-"));
  try {
    inBuild(v1020, () => {
      const owner = "0123456789abcdef0123456789abcdef";
      const session = openSession(createProfileStore(dir), owner);
      const tracker = session.profile("creative");
      tracker.setStat("max_island_plots", 50);
      const published = path.join(dir, "published.island");
      fs.writeFileSync(published, "published record");
      const link = { mnemonic: "1234-5678-9012", version: 2, islandType: "/Game/Playgrounds/Items/Plots/Pandora_Large.Pandora_Large" };
      const stored = [];
      createNewIslandFromLinkCode({ req: { body: { linkCode: link.mnemonic, locale: "en", title: "From a code" } }, tracker, session }, {
        findLink: (code) => (code === link.mnemonic ? link : null),
        storeSave: ({ to }) => stored.push(storePublishedCopy(dir, owner, to, published, link) && to) });
      const [[plotItemId, item]] = Object.entries(tracker.profile.items).filter(([, entry]) => entry.templateId === "CreativePlot:pandora_large");
      assert.equal(item.attributes.title, "From a code");
      assert.deepEqual(stored, [plotItemId]);
      assert.equal(fs.readFileSync(islandFileOf(dir, { owner, plotItemId }), "utf8"), "published record");
      assert.throws(() => createNewIslandFromLinkCode({ req: { body: { linkCode: "0000-0000-0000" } }, tracker, session }, { findLink: () => null }),
        (error) => error.errorCode === "errors.com.epicgames.fortnite.item_not_found");
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("from 7.30 ModifyCreativePlotPermissions sets the island's own permissions (its item's permissions attribute), not the profile's", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Perms1020");
    const [plotItemId] = Object.keys((await queryCreative(backend.port, player)).items);
    const server = await serverOf(backend.port, player);
    const friend = "0123456789abcdef0123456789abcdef";

    const everyone = await mcp(backend.port, server, "ModifyCreativePlotPermissions", { plotItemId, permission: "Public", accountIds: [] }, "dedicated_server");
    assert.equal(everyone.status, 200, JSON.stringify(everyone.body));
    let profile = await queryCreative(backend.port, player);
    assert.deepEqual(profile.items[plotItemId].attributes.permissions, { permission: "Public", whiteList: [] });
    assert.equal(profile.stats.attributes.creative_plot_permissions, undefined, "not the 7.00 stat");

    const back = await mcp(backend.port, server, "ModifyCreativePlotPermissions", { plotItemId, permission: 0, accountIds: [friend, "not-an-id"] }, "dedicated_server");
    assert.equal(back.status, 200, JSON.stringify(back.body));
    profile = await queryCreative(backend.port, player);
    assert.deepEqual(profile.items[plotItemId].attributes.permissions, { permission: "Private", whiteList: [friend] });

    const missing = await mcp(backend.port, server, "ModifyCreativePlotPermissions", { plotItemId: "nope", permission: "Public" }, "dedicated_server");
    assert.deepEqual([missing.status, missing.body.errorCode], [400, "errors.com.epicgames.fortnite.item_not_found"]);
  } finally {
    await backend.close();
  }
});
