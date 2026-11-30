import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { inBuild } from "../src/builds/context.js";
import { isDeletedPlot, loseDeletedIslands, maxDeletedIslands, maxIslandPlots, plotsOf } from "../src/profiles/creative.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { createIslandLinkStore, linkJson } from "../src/services/links/islands.js";
import { islandFileFormat } from "../src/services/dss/transfer.js";
import { dedicatedServerToken, send, startBackend, userLogin } from "./helpers.js";

// Update v10.10's (CL-7955722) Island Select: islands the server makes, deletes and restores (CreateNewIsland, DeleteIsland,
// RestoreDeletedIsland), their code and version (UpdatePlotPublishInfo), the code's version lock, and island files on 10.10.
const v1010 = "7955722";
const v941 = "7609292";
const agentOf = (build, version) => `Fortnite/++Fortnite+Release-${version}-CL-${build} Windows/10.0.19045.1.256.64bit`;
const agent1010 = agentOf(v1010, "10.10");
const as = (port, token, method, url, { agent = agent1010, body, headers = {} } = {}) => send({ host: "127.0.0.1", port, method, path: url,
  headers: { ...(agent ? { "User-Agent": agent } : {}), ...(token ? { Authorization: `bearer ${token}` } : {}), ...headers } }, body);
const mcp = (port, { token, accountId }, command, body = {}, route = "client", agent = agent1010) => as(port, token, "POST",
  `/fortnite/api/game/v2/profile/${accountId}/${route}/${command}?profileId=creative&rvn=-1`,
  { agent, body: JSON.stringify(body), headers: { "Content-Type": "application/json" } });
const profileOf = (response) => (response.body.profileChanges ?? []).find((change) => change.changeType === "fullProfileUpdate")?.profile;
const queryCreative = async (port, player, agent = agent1010) => profileOf(await mcp(port, player, "QueryProfile", {}, "client", agent));
const serverOf = async (port, player) => ({ token: await dedicatedServerToken(port), accountId: player.accountId });

test("10.10's profile has max_island_plots 50 and one island to start from; the server's CreateNewIsland makes one of any of the sixteen types", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "IslandSelect1010");
    const first = await queryCreative(backend.port, player);
    assert.equal(first.stats.attributes.max_island_plots, maxIslandPlots);
    assert.deepEqual(Object.values(first.items).map((item) => [item.templateId, item.attributes.islandIndex]), [["CreativePlot:temperate_medium", 1]]);

    const server = await serverOf(backend.port, player);
    for (const templateId of ["CreativePlot:IceLake_Large", "FlatGrid_Large", "CreativePlot:temperate_medium"]) {
      const made = await mcp(backend.port, server, "CreateNewIsland", { templateId }, "dedicated_server");
      assert.equal(made.status, 200, JSON.stringify(made.body));
      assert.ok(Object.values(profileOf(made).items).some((item) => item.templateId.toLowerCase() === `creativeplot:${templateId.replace(/^CreativePlot:/i, "").toLowerCase()}`),
        "the server's copy of the profile has the island");
    }
    const items = Object.values((await queryCreative(backend.port, player)).items).map((item) => `${item.templateId} ${item.attributes.islandIndex}`).sort();
    assert.deepEqual(items, ["CreativePlot:flatgrid_large 1", "CreativePlot:icelake_large 1", "CreativePlot:temperate_medium 1", "CreativePlot:temperate_medium 2"]);
    const made = Object.values((await queryCreative(backend.port, player)).items).filter((item) => item.attributes.islandIndex === 2 || item.templateId !== "CreativePlot:temperate_medium");
    assert.ok(made.every((item) => !Number.isNaN(Date.parse(item.attributes.last_used_date))), "a new island is the most recently used: the Island Select loads it");

    for (const templateId of ["CreativePlot:razor_medium", "CreativePlot:featured_temperate_medium1", ""]) {
      const refused = await mcp(backend.port, server, "CreateNewIsland", { templateId }, "dedicated_server");
      assert.deepEqual([refused.status, refused.body.errorCode], [400, "errors.com.epicgames.fortnite.item_not_found"], templateId);
    }
    assert.equal((await mcp(backend.port, player, "CreateNewIsland", { templateId: "CreativePlot:kevin_large" })).status, 400, "a server's command");
  } finally {
    await backend.close();
  }
});

test("10.10's DeleteIsland sets deleted_at and RestoreDeletedIsland removes it; the limit counts only islands not deleted", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "DeleteIsland1010");
    const [plotItemId] = Object.keys((await queryCreative(backend.port, player)).items);
    const server = await serverOf(backend.port, player);
    const deleted = await mcp(backend.port, server, "DeleteIsland", { plotItemId }, "dedicated_server");
    assert.equal(deleted.status, 200, JSON.stringify(deleted.body));
    let item = (await queryCreative(backend.port, player)).items[plotItemId];
    assert.ok(!Number.isNaN(Date.parse(item.attributes.deleted_at)), "an ISO date, which the item loader reads as DeletedAt");
    const again = await mcp(backend.port, server, "DeleteIsland", { plotItemId }, "dedicated_server");
    assert.deepEqual([again.status, again.body.errorCode], [400, "errors.com.epicgames.fortnite.island_already_deleted"]);

    const restored = await mcp(backend.port, server, "RestoreDeletedIsland", { plotItemId }, "dedicated_server");
    assert.equal(restored.status, 200, JSON.stringify(restored.body));
    assert.equal(profileOf(restored).items[plotItemId].attributes.deleted_at, undefined, "removed: the loader's default, FDateTime::MaxValue, is not deleted");
    item = (await queryCreative(backend.port, player)).items[plotItemId];
    assert.equal(item.attributes.deleted_at, undefined);
    const notDeleted = await mcp(backend.port, server, "RestoreDeletedIsland", { plotItemId }, "dedicated_server");
    assert.deepEqual([notDeleted.status, notDeleted.body.errorCode], [400, "errors.com.epicgames.fortnite.island_not_deleted"]);
    const unknown = await mcp(backend.port, server, "DeleteIsland", { plotItemId: "nope" }, "dedicated_server");
    assert.deepEqual([unknown.status, unknown.body.errorCode], [400, "errors.com.epicgames.fortnite.item_not_found"]);

    // 50 islands: no 51st, and no restore while at 50.
    await mcp(backend.port, server, "DeleteIsland", { plotItemId }, "dedicated_server");
    for (let made = 0; made < maxIslandPlots; made++) {
      assert.equal((await mcp(backend.port, server, "CreateNewIsland", { templateId: "CreativePlot:flatgrid_large" }, "dedicated_server")).status, 200);
    }
    const over = await mcp(backend.port, server, "CreateNewIsland", { templateId: "CreativePlot:flatgrid_large" }, "dedicated_server");
    assert.deepEqual([over.status, over.body.errorCode], [400, "errors.com.epicgames.fortnite.island_limit_reached"]);
    const full = await mcp(backend.port, server, "RestoreDeletedIsland", { plotItemId }, "dedicated_server");
    assert.deepEqual([full.status, full.body.errorCode], [400, "errors.com.epicgames.fortnite.island_limit_reached"]);
  } finally {
    await backend.close();
  }
});

test("10.10 keeps 50 islands and 5 deleted ones: making another loses the oldest deleted, and a deleted island is lost after 30 days", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-islands1010-"));
  try {
    inBuild(v1010, () => {
      const session = openSession(createProfileStore(dir), "0123456789abcdef0123456789abcdef");
      const tracker = session.profile("creative");
      const now = new Date("2026-11-30T12:00:00Z");
      for (let index = 1; index <= maxIslandPlots; index++) {
        tracker.addItem(`active-${index}`, { templateId: "CreativePlot:temperate_medium", attributes: { islandIndex: index }, quantity: 1 });
      }
      for (let index = 1; index <= maxDeletedIslands; index++) {
        tracker.addItem(`deleted-${index}`, { templateId: "CreativePlot:arctic_medium",
          attributes: { islandIndex: index, deleted_at: new Date(now.getTime() - (10 - index) * 86_400_000).toISOString() }, quantity: 1 });
      }
      const lost = [];
      assert.equal(loseDeletedIslands(tracker, { now, onLost: ({ plotItemId }) => lost.push(plotItemId) }), 0, "55 plots are kept");
      assert.equal(loseDeletedIslands(tracker, { now, room: maxIslandPlots + maxDeletedIslands - 1, onLost: ({ plotItemId }) => lost.push(plotItemId) }), 1);
      assert.deepEqual(lost, ["deleted-1"], "the oldest deleted one");
      tracker.addItem("old", { templateId: "CreativePlot:arctic_medium", attributes: { islandIndex: 9, deleted_at: new Date(now.getTime() - 31 * 86_400_000).toISOString() }, quantity: 1 });
      assert.equal(loseDeletedIslands(tracker, { now, onLost: ({ plotItemId }) => lost.push(plotItemId) }), 1);
      assert.deepEqual(lost, ["deleted-1", "old"]);
      assert.equal(plotsOf(tracker.profile).filter(([, item]) => isDeletedPlot(item)).length, 4);
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("UpdatePlotPublishInfo gives the island its code and version; a code answers its owner's locked version, or the one asked with ?v=", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Publish1010");
    const [plotItemId] = Object.keys((await queryCreative(backend.port, player)).items);
    const server = await serverOf(backend.port, player);
    const info = await mcp(backend.port, server, "UpdatePlotPublishInfo", { plotItemId, linkCode: "1234-5678-9012", linkVersion: 3 }, "dedicated_server");
    assert.equal(info.status, 200, JSON.stringify(info.body));
    const { attributes } = (await queryCreative(backend.port, player)).items[plotItemId];
    assert.deepEqual([attributes.island_code, attributes.last_published_version], ["1234-5678-9012", 3]);
    assert.ok(!Number.isNaN(Date.parse(attributes.last_published_date)));
  } finally {
    await backend.close();
  }

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-links1010-"));
  try {
    const links = createIslandLinkStore(dir);
    const owner = "0123456789abcdef0123456789abcdef";
    const publish = (contents) => links.publish({ accountId: owner, creatorName: "Maker", plotItemId: "plot-1", islandType: "CreativePlot:temperate_medium",
      title: "Box Fights", contents: Buffer.from(contents) });
    const first = publish("v1");
    const second = publish("v2");
    assert.equal(second.mnemonic, first.mnemonic, "re-publishing keeps the code");
    assert.deepEqual([second.version, links.versionsOf(second)], [2, [1, 2]]);
    assert.equal(links.servedVersion(second), 2, "the newest by default");
    assert.equal(links.servedVersion(second, "1"), 1, "?v=1");
    assert.equal(links.servedVersion(second, "7"), 2, "a version it never had");
    assert.ok(links.setActiveVersion(second.mnemonic, 1));
    assert.equal(links.servedVersion(links.get(second.mnemonic)), 1, "locked");
    assert.equal(links.servedVersion(links.get(second.mnemonic), "2"), 2, "a player may still ask for another");
    assert.equal(linkJson(links.get(second.mnemonic), 1).metadata._filePath, `islands/public/${owner}/${second.mnemonic}/1.island`);
    const third = publish("v3");
    assert.equal(links.servedVersion(third), 1, "a new version keeps the lock");
    assert.equal(links.setActiveVersion(second.mnemonic, 9), null);
    assert.ok(links.setActiveVersion(second.mnemonic, null));
    assert.equal(links.servedVersion(links.get(second.mnemonic)), 3);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

// An island file as Core makes one.
function islandFile(type, save = Buffer.from("island record"), build = v941) {
  return Buffer.from(JSON.stringify({ format: islandFileFormat, formatVersion: 1, exportedAt: new Date().toISOString(), build: { changelist: build },
    island: { type, name: "", title: "Box Fights", description: "1v1", meta: {} },
    save: { compression: "gzip", size: save.length, sha256: crypto.createHash("sha256").update(save).digest("hex"), data: zlib.gzipSync(save).toString("base64") } }));
}

test("on 10.10 an import makes a new island with the file's title, the list shows deleted islands and one 50-island slot, and 9.41 keeps its slots", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Import1010");
    const launcher = (method, url, body, headers = {}) => as(backend.port, player.token, method, url, { agent: null, body, headers });
    await queryCreative(backend.port, player);
    const imported = await launcher("POST", `/core/api/creative/islands/import?build=${v1010}`, islandFile("CreativePlot:arctic_competitive_medium1"),
      { "Content-Type": "application/octet-stream" });
    assert.equal(imported.status, 200, JSON.stringify(imported.body));
    assert.deepEqual([imported.body.imported.name, imported.body.imported.title], ["Frosty Fortress 1", "Box Fights"]);
    const item = (await queryCreative(backend.port, player)).items[imported.body.imported.plotItemId];
    assert.deepEqual([item.attributes.title, item.attributes.introduction], ["Box Fights", "1v1"], "its name in the Island Select");

    const server = await serverOf(backend.port, player);
    await mcp(backend.port, server, "DeleteIsland", { plotItemId: imported.body.imported.plotItemId }, "dedicated_server");
    const listed = await launcher("GET", `/core/api/creative/islands?build=${v1010}`);
    assert.equal(listed.status, 200, JSON.stringify(listed.body));
    assert.equal(listed.body.islandSelect, true);
    assert.deepEqual(listed.body.slots.map((slot) => [slot.name, slot.limit, slot.islands, slot.free]), [["Islands", 50, 1, 49]]);
    const row = listed.body.islands.find((island) => island.plotItemId === imported.body.imported.plotItemId);
    assert.equal(row.deleted, true);
    assert.ok(row.deletedAt);

    const exported = await launcher("GET", `/core/api/creative/islands/${imported.body.imported.plotItemId}/export`);
    assert.equal(exported.status, 200, JSON.stringify(exported.body));
    assert.equal(exported.body.island.title, "Box Fights");

    const old = await launcher("GET", `/core/api/creative/islands?build=${v941}`);
    assert.ok(old.body.slots.some((slot) => slot.templateId === "CreativePlot:temperate_medium"), "9.41 lists its island types");
    const newType = await launcher("POST", `/core/api/creative/islands/import?build=${v941}`, islandFile("CreativePlot:kevin_large", undefined, v941),
      { "Content-Type": "application/octet-stream" });
    assert.deepEqual([newType.status, newType.body.errorCode], [400, "errors.com.epicgames.creative.island_type_unavailable"]);
  } finally {
    await backend.close();
  }
});

test("before 10.10 nothing changes: 9.41 is given its island sets and has no max_island_plots", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Islands941");
    const profile = await queryCreative(backend.port, player, agentOf(v941, "9.41"));
    assert.equal(profile.stats.attributes.max_island_plots, undefined);
    assert.ok(Object.keys(profile.items).length > 10);
  } finally {
    await backend.close();
  }
});
