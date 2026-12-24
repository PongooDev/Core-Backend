import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { convertEventLeftovers } from "../src/events/leftovers.js";
import { trackChanges } from "../src/profiles/changes.js";
import { defaultStats } from "../src/profiles/defaults.js";
import { send, startBackend, userLogin } from "./helpers.js";

// 3.5.1: "Granted all players two free Spring Llamas" (events/springgold.js).
function memorySession() {
  const trackers = {};
  return {
    accountId: "test",
    notices: [],
    profile(profileId) {
      trackers[profileId] ??= trackChanges({ profileId, stats: { attributes: defaultStats(profileId) }, items: {} });
      return trackers[profileId];
    }
  };
}
const llamas = (session) => Object.values(session.profile("profile0").profile.items)
  .filter(({ templateId }) => templateId.toLowerCase() === "cardpack:cardpack_event_2018_spring").reduce((sum, { quantity }) => sum + quantity, 0);

test("an account gets two Spring Llamas the first time it loads on 3.5.1, 3.5.2 or 3.6, once in all", () => {
  for (const build of ["4000805", "4008490", "4019403"]) {
    const session = inBuild(build, memorySession);
    inBuild(build, () => convertEventLeftovers(session));
    assert.equal(llamas(session), 2, build);
    for (const later of ["4000805", "4008490", "4019403", "4039451"]) inBuild(later, () => convertEventLeftovers(session));
    assert.equal(llamas(session), 2, build);
  }
});

test("no other build gives them, and leftover Firecracker Tickets still become their own", () => {
  for (const build of ["3541083", "3700114", "3889387", "3942182", "4039451", "4402180", "13498980", "14113327"]) {
    const session = inBuild(build, memorySession);
    inBuild(build, () => convertEventLeftovers(session));
    assert.equal(llamas(session), 0, build);
  }
  const session = inBuild("4000805", memorySession);
  session.profile("profile0").profile.items.tickets = { templateId: "AccountResource:eventcurrency_spring", attributes: {}, quantity: 5 };
  inBuild("4000805", () => convertEventLeftovers(session));
  assert.equal(llamas(session), 3);
});

test("the gift is noted on the saved profile: a player who opened both llamas gets no more", async () => {
  const backend = await startBackend();
  try {
    const { accountId, token } = await userLogin(backend.port, "SpringGift");
    const query = () => send({ host: "127.0.0.1", port: backend.port, method: "POST",
      path: `/fortnite/api/game/v2/profile/${accountId}/client/QueryProfile?profileId=campaign&rvn=-1`,
      headers: { "User-Agent": "Fortnite/4.20.0-4000805+++Fortnite+Release-3.5 Windows/10.0.17134.1.256.64bit", Authorization: `bearer ${token}`,
        "Content-Type": "application/json", "Content-Length": 2 } }, "{}");
    const file = path.join(backend.dataDir, "accounts", accountId, "profiles", "profile0.json");
    const saved = () => JSON.parse(fs.readFileSync(file, "utf8"));
    const isLlama = ({ templateId }) => templateId.toLowerCase() === "cardpack:cardpack_event_2018_spring";
    const count = () => Object.values(saved().items).filter(isLlama).reduce((sum, { quantity }) => sum + quantity, 0);
    assert.equal((await query()).status, 200);
    assert.equal(count(), 2);
    assert.ok(saved().coreMigrations.includes("gift.SpringLlamas2018"));

    const profile = saved();
    profile.items = Object.fromEntries(Object.entries(profile.items).filter(([, item]) => !isLlama(item)));
    fs.writeFileSync(file, JSON.stringify(profile));
    await query();
    assert.equal(count(), 0);
  } finally {
    await backend.close();
  }
});
