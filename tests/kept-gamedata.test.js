import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { indexOfKept } from "../src/admin/describe.js";
import { keepGathered, kept as keptWith } from "../src/gamedata/kept.js";
import { certBuild } from "../src/builds/detect.js";
import { dataBuilds, dataFile } from "../src/gamedata/read.js";
import { tableOfKept } from "../src/gamedata/templates.js";

const kept = (id, names, read = (gathered) => gathered) => keptWith(id, names, read);

test("what a start gathered is used again only while the files it came from are as they were", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-kept-"));
  const file = path.join(dir, "cache", "things.json");
  t.after(() => {
    keepGathered(null);
    fs.rmSync(dir, { recursive: true, force: true });
  });
  assert.equal(kept("things", ["quests"]).value, undefined);
  kept("things", ["quests"]).keep([1]);
  assert.ok(!fs.existsSync(file), "nothing is kept without a data folder");

  keepGathered(dir);
  kept("things", ["quests"]).keep(["gathered"]);
  assert.deepEqual(kept("things", ["quests"]).value, ["gathered"]);
  assert.equal(kept("things", ["quests", "banners"]).value, undefined, "other files");

  const code = fileURLToPath(new URL("../src/admin/describe.js", import.meta.url));
  const statSync = fs.statSync;
  for (const changed of [path.resolve(dataFile(dataBuilds.at(-1), "quests")), code]) {
    for (const field of ["size", "mtimeMs", "ctimeMs"]) {
      const { mock } = t.mock.method(fs, "statSync", (name, ...rest) => {
        const { size, mtimeMs, ctimeMs } = statSync(name, ...rest) ?? {};
        const stat = { size, mtimeMs, ctimeMs };
        if (path.resolve(String(name)) === changed) stat[field] += 1;
        return stat;
      });
      const { value } = kept("things", ["quests"]);
      mock.restore();
      assert.equal(value, undefined, `${path.basename(changed)}'s ${field}`);
    }
  }
  assert.deepEqual(kept("things", ["quests"]).value, ["gathered"]);

  // The right stamp with something else in it.
  kept("whole", ["quests"]).keep({ other: 1 });
  for (const read of [tableOfKept, indexOfKept]) assert.equal(kept("whole", ["quests"], read).value, undefined);
  for (const gathered of [{}, null, { ids: [], has: [] }, { ids: ["a"], has: [[certBuild, "AA=="]] }]) assert.throws(() => tableOfKept(gathered));
  for (const gathered of [{}, null, { infos: [], names: [], templates: [] }]) assert.throws(() => indexOfKept(gathered));

  fs.writeFileSync(file, "{\"stamp\":");
  const again = kept("things", ["quests"]);
  assert.equal(again.value, undefined, "a damaged file");
  again.keep(["again"]);
  assert.deepEqual(kept("things", ["quests"]).value, ["again"]);
  assert.equal(path.basename(path.dirname(dataFile(certBuild, "quests"))), "gamedata");
  assert.ok(fileURLToPath(new URL("../gamedata/quests.json", import.meta.url)) === path.resolve(dataFile(certBuild, "quests")));
});
