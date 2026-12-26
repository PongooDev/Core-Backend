import { test } from "node:test";
import assert from "node:assert/strict";
import { shareWith } from "../src/gamedata/read.js";

test("a build's data keeps the parts it has in common with the one before it once, and reads the same", () => {
  const before = { a: { x: 1, list: [1, { deep: true }] }, b: { y: 2 }, order: { one: 1, two: 2 }, gone: { z: 1 } };
  const text = JSON.stringify({ b: { y: 3 }, a: { x: 1, list: [1, { deep: true }] }, order: { two: 2, one: 1 }, added: null });
  const shared = shareWith(before, JSON.parse(text));
  assert.equal(JSON.stringify(shared), text);
  assert.equal(shared.a, before.a);
  assert.notEqual(shared.b, before.b);
  assert.notEqual(shared.order, before.order, "the same keys in another order are another text");
  assert.equal(shareWith(before, structuredClone(before)), before);
  assert.deepEqual(shareWith({ a: [1, 2] }, { a: { 0: 1, 1: 2 } }), { a: { 0: 1, 1: 2 } });
  assert.deepEqual(shareWith(undefined, { a: 1 }), { a: 1 });
});
