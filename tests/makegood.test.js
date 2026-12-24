import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { convertEventLeftovers } from "../src/events/leftovers.js";
import { getItem } from "../src/gamedata/items.js";
import { grantCosmetic } from "../src/profiles/athena.js";
import { trackChanges } from "../src/profiles/changes.js";
import { defaultStats } from "../src/profiles/defaults.js";
import { send, startBackend, userLogin } from "./helpers.js";

// Epic's gifts for early 2018's downtimes (events/makegood2018.js), once each: 2.4.0's 1,600 Seasonal Gold and 20 Battle Stars, 3.5.1's Troll
// Stash Llama and Rust Bucket.
const count = (items, templateId) => Object.values(items).filter((item) => item.templateId.toLowerCase() === templateId)
  .reduce((sum, { quantity }) => sum + quantity, 0);
const gold = "accountresource:eventcurrency_scaling";
const llama = "cardpack:cardpack_jackpot";
const rustBucket = "athenabackpack:bid_027_scavenger";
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
const held = (session) => { const { items } = session.profile("profile0").profile; return [count(items, gold), count(items, llama)]; };

test("each of their builds has what it gives: the gold and the stars, the llama and the back bling", () => {
  for (const [builds, ids] of [[["3858292", "3870737"], [gold, "accountresource:athenaseasonalbp"]], [["4000805", "4008490", "4019403"], [llama]]]) {
    for (const build of builds) for (const id of ids) assert.ok(inBuild(build, () => getItem(id)), `${build} ${id}`);
  }
  for (const build of ["4000805", "4008490", "4019403"]) {
    assert.equal(inBuild(build, () => grantCosmetic({ ...memorySession(), hasProfile: () => true }, rustBucket))?.templateId.toLowerCase(), rustBucket, build);
  }
});

test("Save the World's come once, on the first of their builds an account loads on, and on no other build", () => {
  for (const [builds, given] of [[["3858292", "3870737"], [1600, 0]], [["4000805", "4008490", "4019403"], [0, 1]]]) {
    for (const first of builds) {
      const session = inBuild(first, memorySession);
      for (const build of [first, ...builds]) {
        inBuild(build, () => convertEventLeftovers(session));
        assert.deepEqual(held(session), given, `${first} then ${build}`);
      }
    }
  }
  for (const build of ["3541083", "3700114", "3807424", "3841827", "3847564", "3889387", "3942182", "4039451", "5046157", "13498980", "14113327"]) {
    const session = inBuild(build, memorySession);
    inBuild(build, () => convertEventLeftovers(session));
    assert.deepEqual(held(session), [0, 0], build);
    assert.ok(!(session.profile("profile0").profile.coreMigrations ?? []).some((note) => /^gift\.(Downtime|Outage)/.test(note)), build);
  }
});

test("over HTTP on 2.4, then 3.5.1: both halves of each, saved, and not again", async () => {
  const backend = await startBackend();
  try {
    const { accountId, token } = await userLogin(backend.port, "MakeGood");
    const mcp = (agent, command, profileId) => send({ host: "127.0.0.1", port: backend.port, method: "POST",
      path: `/fortnite/api/game/v2/profile/${accountId}/client/${command}?profileId=${profileId}&rvn=-1`,
      headers: { "User-Agent": agent, Authorization: `bearer ${token}`, "Content-Type": "application/json", "Content-Length": 2 } }, "{}");
    const saved = (profileId) => JSON.parse(fs.readFileSync(path.join(backend.dataDir, "accounts", accountId, "profiles", `${profileId}.json`), "utf8"));
    const login = async (agent, campaign) => {
      for (const profileId of [campaign, "athena"]) {
        for (const command of ["QueryProfile", "ClientQuestLogin"]) assert.equal((await mcp(agent, command, profileId)).status, 200, `${command} ${profileId}`);
      }
    };
    const starsOf = () => {
      // Season 2's tiers take ten stars each.
      const { book_level: tier, book_xp: stars } = saved("athena").stats.attributes;
      return (tier - 1) * 10 + (stars ?? 0);
    };
    for (let time = 1; time <= 2; time++) {
      await login("game=Fortnite, engine=UE4, build=++Fortnite+Release-2.4-CL-3858292", "profile0");
      assert.equal(count(saved("profile0").items, gold), 1600, `login ${time}`);
      assert.equal(starsOf(), 20, `login ${time}`);
      assert.equal(count(saved("athena").items, rustBucket), 0);
    }
    for (let time = 1; time <= 2; time++) {
      await login("Fortnite/4.20.0-4000805+++Fortnite+Release-3.5 Windows/10.0.17134.1.256.64bit", "campaign");
      assert.equal(count(saved("profile0").items, llama), 1, `login ${time}`);
      assert.equal(count(saved("athena").items, rustBucket), 1, `login ${time}`);
    }
    for (const profileId of ["profile0", "athena"]) {
      for (const note of ["gift.Downtime2018", "gift.Outage2018"]) assert.equal(saved(profileId).coreMigrations.filter((held) => held === note).length, 1, `${profileId} ${note}`);
    }
  } finally {
    await backend.close();
  }
});
