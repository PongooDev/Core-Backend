import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { clientQuestLogin } from "../src/services/mcp/commands/ClientQuestLogin.js";
import { setAffiliateName } from "../src/services/mcp/commands/SetAffiliateName.js";
import { configureCreators } from "../src/store/creators.js";

// #ShareTheLove (events/sharethelove.js): 7.40 gives the Cuddle Hearts Wrap to whoever supports a creator.
const wrap = "athenaitemwrap:wrap_016_cuddleteam";
const settings = { creators: [{ id: "1", accountId: "maker", code: "Maker", enabled: true }] };

function world(fn) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-sharethelove-"));
  configureCreators(() => settings);
  try {
    return fn((build, accountId, run) => inBuild(build, () => run(openSession(createProfileStore(dataDir), accountId))));
  } finally {
    configureCreators(null);
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}
const count = (session) => Object.values(session.profile("athena").profile.items).filter(({ templateId }) => templateId.toLowerCase() === wrap).length;
const login = (session) => clientQuestLogin({ session, notifications: [], profileId: "athena" });
const support = (session, affiliateName) => setAffiliateName({ req: { body: { affiliateName } }, session });

test("7.40 gives the Cuddle Hearts Wrap as a creator's code is entered, once, and to no one without a code", () => world((on) => on("5046157", "player", (session) => {
  login(session);
  assert.equal(count(session), 0);
  assert.throws(() => support(session, "Nobody"));
  assert.equal(count(session), 0);
  support(session, "maker");
  assert.equal(count(session), 1);
  support(session, "");
  support(session, "maker");
  login(session);
  assert.equal(count(session), 1);
})));

test("a code set on 7.20 brings it at 7.40's login; 7.20 and 8.00 give none", () => world((on) => {
  for (const [build, accountId] of [["4727874", "early"], ["5203069", "late"]]) on(build, accountId, (session) => {
    support(session, "maker");
    login(session);
    assert.equal(count(session), 0, build);
    session.save?.();
    if (accountId === "early") inBuild("5046157", () => {
      login(session);
      assert.equal(count(session), 1);
    });
  });
}));

test("a code whose creator was turned off since brings nothing until it is on again", () => world((on) => {
  on("4727874", "off", (session) => {
    support(session, "maker");
    inBuild("5046157", () => {
      configureCreators(() => ({ creators: settings.creators.map((creator) => ({ ...creator, enabled: false })) }));
      login(session);
      assert.equal(count(session), 0);
      configureCreators(() => settings);
      login(session);
      assert.equal(count(session), 1);
    });
  });
}));
