import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { exclusiveItemsEngineSection } from "../src/events/exclusiveitems.js";
import { clientToken, get, post, send, startBackend, userLogin } from "./helpers.js";

// Core-Backend #586: the Creative islands a build has but doesn't list (gamedata/creativeplots.js), and the exclusive items'
// console variable (events/exclusiveitems.js).
const agentOf = (version, cl) => `game=Fortnite, engine=UE4, build=++Fortnite+Release-${version}-CL-${cl}`;
const agent1530 = agentOf("15.30", "15341163");
const mega = "creativeplot:brisland_mega";
const loki = "creativeplot:loki_large";

const creative = async (port, { accountId, token }, agent = agent1530) => {
  const { body } = await send({ host: "127.0.0.1", port, method: "POST", path: `/fortnite/api/game/v2/profile/${accountId}/client/QueryProfile?profileId=creative&rvn=-1`,
    headers: { "User-Agent": agent, Authorization: `bearer ${token}`, "Content-Type": "application/json" } }, "{}");
  const { profile } = body.profileChanges[0];
  return { plots: Object.values(profile.items).map(({ templateId }) => templateId.toLowerCase()), limit: profile.stats.attributes.max_island_plots, items: profile.items };
};

test("the unreleased islands come with the switch, on the builds that have them, and go without being lost", async () => {
  const backend = await startBackend();
  const { port } = backend;
  const flip = async (unreleasedIslands) => assert.equal((await post(port, "/admin/api/settings", undefined, { unreleasedIslands })).status, 200);
  try {
    const player = await userLogin(port, "Islander");
    assert.equal((await get(port, "/admin/api/settings")).body.unreleasedIslands, false);
    assert.deepEqual((await creative(port, player)).plots, ["creativeplot:temperate_medium"]);

    await flip(true);
    const given = await creative(port, player);
    assert.ok(given.plots.includes(mega) && given.plots.includes(loki));
    assert.ok(given.plots.includes("creativeplot:temperate_medium"));
    assert.equal(given.limit, 50 + given.plots.length - 1);
    assert.equal((await creative(port, player)).plots.length, given.plots.length);
    // 13.00 has the map's plot and no list of the others here; 12.61 has neither.
    assert.deepEqual((await creative(port, player, agentOf("13.00", "13649278"))).plots.sort(), [mega, "creativeplot:temperate_medium"]);
    const older = await creative(port, player, agentOf("12.61", "13498980"));
    assert.deepEqual([older.plots, older.limit], [["creativeplot:temperate_medium"], 50]);

    await flip(false);
    const off = await creative(port, player);
    assert.deepEqual([off.plots, off.limit], [["creativeplot:temperate_medium"], 50]);
    await flip(true);
    const back = await creative(port, player);
    assert.deepEqual(Object.keys(back.items).sort(), Object.keys(given.items).sort());
  } finally {
    backend.close();
  }
});

const engineIni = (port, token, build) => new Promise((resolve, reject) => {
  http.get({ host: "127.0.0.1", port, path: "/fortnite/api/cloudstorage/system/DefaultEngine.ini",
    headers: { "User-Agent": `game=Fortnite, engine=UE4, build=${build}`, Authorization: `bearer ${token}` } }, (res) => {
    const chunks = [];
    res.on("data", (chunk) => chunks.push(chunk));
    res.on("end", () => resolve(Buffer.concat(chunks).toString("utf8").split("\r\n")));
  }).on("error", reject);
});

test("the exclusive items' variable is sent from 14.00 with the switch on, in one section with the build's others", async () => {
  const all = { builtInEmotes: true, exclusiveItems: true };
  assert.equal(exclusiveItemsEngineSection("14211474", all), "[ConsoleVariables]\r\nItemAccess.ForcedMontageAccess=1\r\n");
  assert.equal(exclusiveItemsEngineSection("15341163", { exclusiveItems: true }), "[ConsoleVariables]\r\nItemAccess.ForcedMontageAccess=1\r\nCustomizationPicker.ShowTileAlertIcons=0\r\n");
  // The emotes alone: on for the game, and not the value the server keeps the gliders and pickaxes for.
  assert.equal(exclusiveItemsEngineSection("15341163", { builtInEmotes: true }), "[ConsoleVariables]\r\nItemAccess.ForcedMontageAccess=2\r\n");
  assert.equal(exclusiveItemsEngineSection("14113327", all), "");
  assert.equal(exclusiveItemsEngineSection("15341163", {}), "");
  const backend = await startBackend();
  const { port } = backend;
  try {
    const token = await clientToken(port);
    const build = "++Fortnite+Release-15.30-CL-15341163";
    assert.ok(!(await engineIni(port, token, build)).includes("ItemAccess.ForcedMontageAccess=1"));
    assert.equal((await post(port, "/admin/api/settings", undefined, { exclusiveItems: true })).status, 200);
    const lines = await engineIni(port, token, build);
    assert.equal(lines.filter((line) => line === "[ConsoleVariables]").length, 1);
    const at = lines.indexOf("[ConsoleVariables]");
    assert.deepEqual(lines.slice(at, at + 3), ["[ConsoleVariables]", "p.UseAsyncInterpolation=0", "ItemAccess.ForcedMontageAccess=1"]);
  } finally {
    backend.close();
  }
});
