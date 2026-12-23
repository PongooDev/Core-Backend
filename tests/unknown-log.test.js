import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { recordUnknown } from "../src/log.js";

test("the unknown requests' files: one per build, each with a longest size, long bodies shortened", () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-unknown-"));
  const dir = path.join(dataDir, "logs", "unknown");
  const record = (build, body = {}) => recordUnknown(dataDir, { method: "POST", path: "/x", originalUrl: "/x", query: {}, body,
    get: (name) => (name === "user-agent" ? `Fortnite+Release-CL-${build}` : undefined) });
  const lines = (name) => fs.readFileSync(path.join(dir, `${name}.jsonl`), "utf8").trim().split("\n").map((line) => JSON.parse(line));
  try {
    record("5203069", { a: 1 });
    record("5203069", { text: "x".repeat(200_000) });
    assert.deepEqual(lines("5203069")[0].body, { a: 1 });
    assert.match(lines("5203069")[1].body, /\(200011 characters\)$/);
    assert.ok(lines("5203069")[1].body.length < 40_000);

    record("9".repeat(300));
    for (let i = 0; i < 150; i++) record(String(7_000_000 + i));
    assert.ok(fs.readdirSync(dir).length <= 101);
    assert.ok(lines("unknown").some(({ build }) => build === "7000149"));
    record("5203069");
    assert.equal(lines("5203069").length, 3, "a build with a file keeps it");

    const full = path.join(dir, "7000000.jsonl");
    fs.truncateSync(full, 20 * 1024 * 1024);
    record("7000000");
    assert.equal(fs.statSync(full).size, 20 * 1024 * 1024);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
