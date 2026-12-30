import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { knownTemplate, prepareTemplateIndex, templateIndexReady } from "../src/admin/describe.js";
import { inBuild } from "../src/builds/context.js";
import { prepareGameData } from "../src/gamedata/prepare.js";
import { dataBuilds } from "../src/gamedata/read.js";
import { isForeignTemplate } from "../src/gamedata/templates.js";

// Core-Backend #580: every build's data is read in steps, at start or by whoever needs it first. A file that can't be read
// once fails that reading alone: the next asks again, and nobody waits for a reading that has ended.
test("a game data file that can't be read once fails one reading, and the next one succeeds", async (t) => {
  const file = dataBuilds.slice(1).map((build) => path.join("gamedata", build, "quests.json")).find((name) => fs.existsSync(name));
  const readFileSync = fs.readFileSync;
  const index = path.join("gamedata", "index", `${dataBuilds[1]}.json`);
  let failing = false;
  t.mock.method(fs, "readFileSync", (name, ...rest) => {
    if (failing && (String(name).endsWith(file) || String(name).endsWith(index))) {
      failing = false;
      throw new Error("locked by another program");
    }
    return readFileSync(name, ...rest);
  });
  const locked = /locked by another program/;
  const arcticIsForeign = () => inBuild("4629139", () => isForeignTemplate("CreativePlot:arctic_medium"));

  failing = true;
  await assert.rejects(prepareGameData(), locked);
  failing = true;
  assert.throws(arcticIsForeign, locked);
  assert.equal(arcticIsForeign(), true);
  await prepareGameData();

  failing = true;
  await assert.rejects(prepareTemplateIndex(), locked);
  failing = true;
  assert.throws(() => knownTemplate("Quest:stonewoodquest_filler_1_d2"), locked);
  assert.ok(!templateIndexReady());
  await prepareTemplateIndex();
  assert.equal(knownTemplate("Quest:stonewoodquest_filler_1_d2").templateId, "Quest:stonewoodquest_filler_1_d2");
  assert.equal(failing, false);
});
