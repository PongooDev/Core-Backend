import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readJson, writeJson } from "../src/json-file.js";
import { createProfileStore } from "../src/profiles/store.js";

const folder = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-json-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};
// renameSync refused so many times with that code, then as usual.
const refuse = (t, code, times) => {
  const rename = fs.renameSync;
  let left = times;
  return t.mock.method(fs, "renameSync", (from, to) => {
    if (left-- > 0) throw Object.assign(new Error(`${code}: refused, rename '${from}' -> '${to}'`), { code });
    return rename.call(fs, from, to);
  });
};

test("a file another program holds open for a moment is saved all the same", (t) => {
  const dir = folder(t);
  const file = path.join(dir, "state.json");
  for (const code of ["EPERM", "EACCES", "EBUSY"]) {
    const { mock } = refuse(t, code, 1);
    writeJson(file, { code });
    assert.equal(mock.callCount(), 2, code);
    mock.restore();
    assert.deepEqual(readJson(file), { code });
  }
  assert.deepEqual(fs.readdirSync(dir), ["state.json"], "nothing is left beside it");

  const profiles = createProfileStore(dir);
  const profile = profiles.load("player", "athena");
  profile.stats.attributes.level = 42;
  const { mock } = refuse(t, "EPERM", 1);
  profiles.save(profile);
  mock.restore();
  assert.equal(createProfileStore(dir).read("player", "athena").stats.attributes.level, 42);
});

test("a file that stays held reports the error after a short while, and any other error at once", (t) => {
  const file = path.join(folder(t), "state.json");
  writeJson(file, { saved: 1 });
  for (const [code, tries] of [["EPERM", 5], ["ENOSPC", 1]]) {
    const { mock } = refuse(t, code, Infinity);
    const started = Date.now();
    assert.throws(() => writeJson(file, { saved: 2 }), { code });
    assert.equal(mock.callCount(), tries, code);
    if (tries > 1) assert.ok(Date.now() - started >= 140, "it waited between the tries");
    mock.restore();
    assert.deepEqual(readJson(file), { saved: 1 }, "the saved file is as it was");
  }
  writeJson(file, { saved: 3 });
  assert.deepEqual(readJson(file), { saved: 3 }, "and the next change is saved");
});
