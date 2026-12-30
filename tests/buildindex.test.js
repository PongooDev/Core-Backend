import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { certBuild } from "../src/builds/detect.js";
import { buildIndex, changeBetween, changed } from "../src/gamedata/buildindex.js";
import { buildGameData, dataBuilds, dataFile, shareWith } from "../src/gamedata/read.js";
import { readTemplateIds } from "../tools/overlay/buildindex.mjs";

const again = "run node tools/overlay/buildindex.mjs";

test("each build's index gives the template ids and the athena data its files have, in their order", () => {
  const folder = path.join(path.dirname(dataFile(certBuild, "athena")), "index");
  assert.deepEqual(fs.readdirSync(folder).sort(), dataBuilds.map((build) => `${build}.json`).sort(), again);
  const certFiles = new Map();
  const ids = new Set();
  let athena;
  for (const build of dataBuilds) {
    const index = buildIndex(build);
    assert.equal(index.stale, false, `${build}'s data changed: ${again}`);
    for (const id of index.templates.removed) ids.delete(id);
    for (const id of index.templates.added) ids.add(id);
    assert.deepEqual([...ids].sort(), [...readTemplateIds(build, certFiles)].sort(), `${build}: ${again}`);
    const own = buildGameData(build, "athena", {});
    athena = build === certBuild ? own : changed(athena, index.athena);
    assert.ok(JSON.stringify(athena) === JSON.stringify(own), `${build}'s athena data: ${again}`);
  }
});

test("a change between two builds' data keeps the keys' order and what didn't change", () => {
  const same = { a: [1, { b: 2 }] };
  const before = { same, gone: 1, list: [{ x: 1 }, { y: 2 }], last: { z: 1 } };
  for (const after of [
    { same, list: [{ x: 1 }, { y: 3 }], last: { z: 1 }, more: null },
    { first: 0, same, middle: { q: 1 }, gone: 1, list: [], last: {} },
    { last: { w: 0, z: 1 }, list: [{ x: 1 }, { y: 2 }], added: 1, same },
    { same: { a: 5 }, gone: { to: 1 }, list: { items: 2 }, last: "text" },
    {}
  ]) {
    const own = shareWith(before, structuredClone(after));
    const made = changed(before, JSON.parse(JSON.stringify(changeBetween(before, own))));
    assert.equal(JSON.stringify(made), JSON.stringify(after));
    if (after.same === same) assert.equal(made.same, same);
  }
  assert.equal(changeBetween(before, before), undefined);
  assert.equal(changed(before, null), before);
});

test("an index that doesn't match its data's size is stale, and there is none for a build without one", (t) => {
  const build = dataBuilds.at(-1);
  assert.equal(buildIndex("1"), undefined);
  const statSync = fs.statSync;
  const sized = (change) => {
    const { mock } = t.mock.method(fs, "statSync", (name, ...rest) => {
      const stat = statSync(name, ...rest);
      return path.resolve(String(name)) === path.resolve(dataFile(build, "quests")) ? change(stat) : stat;
    });
    const { stale } = buildIndex(build);
    mock.restore();
    return stale;
  };
  const [bytes, lines] = buildIndex(build).sources.quests;
  assert.deepEqual([bytes, bytes + lines, bytes + 1].map((size) => sized(() => ({ size }))), [false, false, true], "LF, CRLF, changed");
  assert.equal(sized(() => undefined), true, "gone");
});
