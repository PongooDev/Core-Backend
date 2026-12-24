import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { configureEvents } from "../src/events/events.js";
import { convertEventLeftovers } from "../src/events/leftovers.js";
import { grantItem } from "../src/profiles/items.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { areTicketsTaken } from "../src/store/catalog.js";

const snowflakes = "AccountResource:eventcurrency_snowballs";
const springTickets = "AccountResource:eventcurrency_spring";
const holidayLlama = "CardPack:cardpack_event_2017_winter";
const springLlama = "CardPack:cardpack_event_2018_spring";

// What 1,500 tickets are once an account has loaded on each of the builds in turn.
function afterLoads(tickets, llama, builds) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "leftovers-"));
  try {
    const store = createProfileStore(dir);
    return builds.map((build, index) => inBuild(build, () => {
      const session = openSession(store, "leftovers");
      if (index === 0) grantItem(session, tickets, 1500);
      convertEventLeftovers(session);
      session.commit();
      const count = (id) => Object.values(session.profile("profile0").profile.items).filter(({ templateId }) => templateId.toLowerCase() === id.toLowerCase())
        .reduce((sum, { quantity }) => sum + quantity, 0);
      return [count(tickets), count(llama)];
    }));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("an ended event's tickets stay while the build's store takes them for a later event's llama, and convert after", () => {
  for (const build of ["4629139", "5046157", "10708866", "11265652"]) assert.deepEqual(afterLoads(snowflakes, holidayLlama, [build]), [[1500, 0]], build);
  for (const build of ["5203069", "6165369"]) assert.deepEqual(afterLoads(springTickets, springLlama, [build]), [[1500, 0]], build);
  assert.deepEqual(afterLoads(snowflakes, holidayLlama, ["11265652", "11556442", "11265652"]), [[1500, 0], [0, 1], [0, 1]]);
  assert.deepEqual(afterLoads(springTickets, springLlama, ["6165369", "6337466"]), [[1500, 0], [0, 2]]);
  assert.deepEqual(afterLoads(snowflakes, holidayLlama, ["3847564"]), [[0, 1]], "2.3, the event's end");
});

test("11.30's Snowflake Tickets stay on the season's days before its llama too", () => {
  configureEvents({ mode: "auto", seasonStarts: { 11: new Date().toISOString().slice(0, 10) } });
  try {
    assert.equal(inBuild("10708866", () => areTicketsTaken(snowflakes)), false);
    assert.deepEqual(afterLoads(snowflakes, holidayLlama, ["10708866"]), [[1500, 0]]);
  } finally {
    configureEvents(null);
  }
});
