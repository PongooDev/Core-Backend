import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createTokenStore } from "../src/accounts/tokens.js";
import { createSnapshotWriter, DamagedJsonError, readJson } from "../src/json-file.js";
import { createAdminAuthStore } from "../src/admin/auth.js";
import { createSettingsStore } from "../src/settings/store.js";

// What a crash or power cut can leave behind a temp-file-and-rename write (Core-Launcher #34): the rename, but not the
// data, so the file is empty or all zero bytes.
const damaged = ["", "\0".repeat(64)];

function tempData() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "core-backend-damaged-"));
}

test("a file that doesn't parse names itself", () => {
  const dir = tempData();
  try {
    for (const content of damaged) {
      const file = path.join(dir, "bans.json");
      fs.writeFileSync(file, content);
      assert.throws(() => readJson(file), (error) => error instanceof DamagedJsonError && error.message.startsWith(`${file} is damaged and can't be read (it is empty)`));
    }
    // Half a file: the reason is JSON.parse's, without the zero bytes it quotes.
    fs.writeFileSync(path.join(dir, "bans.json"), "{\"bans\": [\0");
    assert.throws(() => readJson(path.join(dir, "bans.json")), (error) => !/\0/.test(error.message) && error.reason.includes("JSON"));
    // A missing file is still the usual ENOENT.
    assert.throws(() => readJson(path.join(dir, "missing.json")), { code: "ENOENT" });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("a damaged tokens.json costs a login, not the start", () => {
  const dir = tempData();
  try {
    for (const content of damaged) {
      fs.writeFileSync(path.join(dir, "tokens.json"), content);
      const tokens = createTokenStore(dir);
      assert.equal(typeof tokens, "object");
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("main.js says which file stopped its start, and exits with code 1", () => {
  const dir = tempData();
  try {
    const account = path.join(dir, "accounts", "0123456789abcdef0123456789abcdef", "account.json");
    fs.mkdirSync(path.dirname(account), { recursive: true });
    fs.writeFileSync(account, "\0".repeat(64));
    const main = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "main.js");
    // A test port (never 5595); the start stops before it listens.
    const run = spawnSync(process.execPath, [main, "--port", "5747", "--data", dir], { encoding: "utf8", timeout: 60000 });
    assert.equal(run.status, 1, run.stdout + run.stderr);
    assert.match(run.stdout, /\[Core\] Couldn't start: .*account\.json is damaged and can't be read/);
    assert.doesNotMatch(run.stdout, /already in use/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("a state file that can't be written for a moment is written later, and the backend keeps running", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-backend-snapshot-"));
  const file = path.join(dir, "state.json");
  const until = async (done) => { for (let tries = 0; !done() && tries < 100; tries++) await new Promise((resolve) => setTimeout(resolve, 20)); };
  try {
    fs.mkdirSync(file); // in the way: the rename onto it fails, as Windows' does while another program has the file open
    let snapshots = 0;
    const writer = createSnapshotWriter(file, () => ({ value: ++snapshots }), 10, 50);
    writer.schedule();
    await until(() => snapshots >= 2);
    assert.ok(snapshots >= 2);
    fs.rmdirSync(file);
    await until(() => fs.existsSync(file));
    assert.ok(readJson(file).value >= 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("a damaged admin-users.json stops the start and is left as it is", () => {
  const dir = tempData();
  try {
    const file = path.join(dir, "admin-users.json");
    for (const content of [...damaged, "{\"users\":["]) {
      fs.writeFileSync(file, content);
      assert.throws(() => createAdminAuthStore(dir), DamagedJsonError);
      assert.equal(fs.readFileSync(file, "utf8"), content);
    }
    fs.rmSync(file);
    assert.equal(createAdminAuthStore(dir).hasUsers(), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("a damaged settings.json stops the start and is left as it is", () => {
  const dir = tempData();
  try {
    const file = path.join(dir, "settings.json");
    for (const content of [...damaged, "{\"requirePassword\":true,"]) {
      fs.writeFileSync(file, content);
      assert.throws(() => createSettingsStore(dir), DamagedJsonError);
      assert.equal(fs.readFileSync(file, "utf8"), content);
    }
    // A file from another version with one unusable value still opens.
    fs.writeFileSync(file, JSON.stringify({ requirePassword: true, events: { rotationHour: "late" } }));
    assert.equal(createSettingsStore(dir).get().requirePassword, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
