import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { get, post, startBackend, userLogin } from "./helpers.js";
import { inSlices } from "../src/slices.js";

const busyFor = (ms) => {
  const end = performance.now() + ms;
  while (performance.now() < end);
};

test("work on every entry lets others in between and answers in the entries' order", async () => {
  let others = 0;
  let done = false;
  const other = () => {
    others++;
    if (!done) setImmediate(other);
  };
  setImmediate(other);
  const doubled = await inSlices([1, 2, 3, 4, 5, 6, 7, 8], (entry) => {
    busyFor(25);
    return entry * 2;
  });
  done = true;
  assert.deepEqual(doubled, [2, 4, 6, 8, 10, 12, 14, 16]);
  assert.ok(others >= 7, `others ran ${others} times`);
  await assert.rejects(inSlices([1], () => { throw new Error("no"); }), /no/);
});

// Core-Backend #580: the panel's actions on every account.
test("the ticket conversions and the quota reset reach every account, and pass over one whose profile can't be read", async () => {
  const backend = await startBackend();
  try {
    const players = [];
    for (const name of ["SliceAnn", "SliceBob", "SliceCat"]) players.push((await userLogin(backend.port, name)).accountId);
    const admin = (route, body) => post(backend.port, `/admin/api${route}`, undefined, body);
    for (const id of players) {
      assert.equal((await admin(`/accounts/${id}/grant`, { templateId: "AccountResource:eventcurrency_candy", quantity: 1100 })).status, 200);
      assert.equal((await admin(`/accounts/${id}/grant`, { templateId: "AccountResource:eventcurrency_stormzone", quantity: 2500 })).status, 200);
    }
    fs.writeFileSync(path.join(backend.dataDir, "accounts", players[1], "profiles", "profile0.json"), "{");
    assert.deepEqual((await admin("/events/actions/convert-candy", {})).body, { success: true, convertedProfiles: 2, totalLlamasGranted: 4, candyPerLlama: 500 });
    assert.deepEqual((await admin("/events/actions/convert-storm-tickets", {})).body, { success: true, convertedProfiles: 2, totalLlamasGranted: 4, ticketsPerLlama: 1000 });
    assert.equal((await admin("/events/actions/convert-candy", {})).body.convertedProfiles, 0, "once");
    assert.deepEqual((await admin("/events/actions/reset-quotas", {})).body, { success: true, resetProfiles: 2 });
    const { items } = (await get(backend.port, `/admin/api/accounts/${players[2]}`)).body;
    const held = (name) => items.find(({ templateId }) => templateId.toLowerCase() === `accountresource:eventcurrency_${name}`)?.quantity;
    assert.deepEqual([held("candy"), held("stormzone")], [100, 500]);
  } finally {
    backend.close();
  }
});
