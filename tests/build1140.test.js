import { test } from "node:test";
import assert from "node:assert/strict";
import { eventCard, eventSchedules } from "../src/admin/eventschedules.js";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, versionOf } from "../src/builds/detect.js";
import { apolloIntroRuntimeOptions } from "../src/events/apollointro.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { sanitizeDatedFlags } from "../src/events/datedflags.js";
import { activeEventFlags, configureEvents, dungeonsFlag, lobbySeason11 } from "../src/events/events.js";
import { eventQuests } from "../src/events/fortnitemares.js";
import { frostnite2019WeekNow, season11Frostnite } from "../src/events/frostnite2019.js";
import { galileo1130States, galileoChallengesFlagsNow } from "../src/events/galileo2019.js";
import { season11WinterFest1 } from "../src/events/hollyjollyransom.js";
import { ltms } from "../src/events/ltms.js";
import { misfitToysQuests, season11WinterFest3 } from "../src/events/misfittoys.js";
import { eventQuestLine } from "../src/events/quests.js";
import { winterfestStates } from "../src/events/winterfest2019.js";
import { athenaChallengeSchedules, athenaCosmetics, athenaSeason } from "../src/gamedata/athena.js";
import { getQuest } from "../src/gamedata/quests.js";
import { dataBuild } from "../src/gamedata/read.js";
import { configureItemShop } from "../src/store/itemshop.js";
import { post, send, startBackend, userLogin } from "./helpers.js";

// Fortnite 11.40 (CL-11039906, Update v11.40, 14 January 2020), Chapter 2 Season 1's ninth and last build, on its own data
// (gamedata/11039906).
const v1140 = "11039906";
const v1131 = "10800459";
const userAgent1140 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-11.40-CL-11039906";
const withConfig = (config, run) => {
  configureEvents(config);
  try {
    return run();
  } finally {
    configureEvents(null);
  }
};
const at = (iso) => new Date(iso);
const season11 = (dated = {}) => ({ mode: "auto", seasonStarts: { 11: "2019-10-15" }, datedFlags: sanitizeDatedFlags(dated) });

// Season 11's replay set so that the real clock stands at a day of Epic's season, `at` giving another moment of that replay.
const onReplay = (iso, run) => {
  const dayMs = 24 * 60 * 60 * 1000;
  const days = Math.floor((Date.parse(iso) - Date.parse("2019-10-15T00:00:00.000Z")) / dayMs);
  const start = Math.floor(Date.now() / dayMs) * dayMs - days * dayMs;
  configureItemShop({ mode: "fnbr", seasonStarts: { 11: new Date(start).toISOString() } });
  configureEvents({ mode: "auto" });
  try {
    return run((moment) => new Date(start + Date.parse(moment) - Date.parse("2019-10-15T00:00:00.000Z")));
  } finally {
    configureEvents(null);
    configureItemShop(null);
  }
};

test("11.40 is CL-11039906 on its own data, Chapter 2 Season 1's Battle Pass as 11.31's, with the OT2 to OT4 weekly challenges", () => {
  assert.equal(versionOf(v1140), "11.40");
  assert.deepEqual(allowedBuildList(["11.40"]), [v1140]);
  assert.equal(dataBuild(v1140), v1140);
  assert.equal(dataBuild(v1131), v1131, "11.31 keeps its own data");
  assert.equal(releasedOn(v1140), Date.UTC(2020, 0, 14));
  const pass = (build) => inBuild(build, () => [athenaSeason().bookFreeRewards, athenaSeason().bookPaidRewards, athenaSeason().punchCard]);
  assert.deepEqual(pass(v1140), pass(v1131));
  const added = Object.keys(inBuild(v1140, athenaCosmetics)).filter((id) => !inBuild(v1131, athenaCosmetics)[id]);
  assert.equal(added.length, 82);
  const schedules = inBuild(v1140, athenaChallengeSchedules);
  for (const bundle of ["missionbundle_s11_ot2", "missionbundle_s11_ot3", "missionbundle_s11_ot4"]) {
    assert.ok(JSON.stringify(schedules.season11_mission_schedule).toLowerCase().includes(bundle), bundle);
    assert.ok(!JSON.stringify(inBuild(v1131, athenaChallengeSchedules).season11_mission_schedule).toLowerCase().includes(bundle), `${bundle} isn't 11.31's`);
  }
});

test("11.40 keeps the lobby, the intro, Dungeons, the LTMs and 11.31's playlists; the Star Wars map and Winterfest stay 11.31's", () => {
  withConfig({ mode: "auto" }, () => {
    const flags = activeEventFlags(v1140);
    for (const flag of [lobbySeason11, dungeonsFlag]) assert.ok(flags.includes(flag), flag);
    assert.ok(!flags.includes("EventFlag.LTM_Sourdropper"), "Sour Dropper is 11.50's");
  });
  assert.deepEqual(apolloIntroRuntimeOptions(v1140, {}), ["bEnableApolloIntro=true"]);
  for (const id of ["teamRumbleSeason11", "creative", "tutorial", "arenaSolo", "arenaSquads", "battleLab"]) {
    const [first, last] = ltms.find((ltm) => ltm.id === id).builds;
    assert.ok(first <= Number(v1140) && Number(v1140) <= last, id);
  }
  assert.deepEqual(buildPlaylists[v1140].Playlist_Gungame_Reverse, [999, 16, 1, 1]);
  assert.deepEqual(withConfig(season11(), () => galileo1130States(at("2020-01-15T12:00:00Z"), v1140)[0]?.events ?? []), []);
  assert.ok(!withConfig(season11(), () => galileoChallengesFlagsNow(at("2020-01-15T12:00:00Z"), v1140)).length);
  assert.deepEqual(withConfig(season11(), () => winterfestStates(at("2019-12-20T00:00:00Z"), v1140)[0]?.events ?? []), []);
  for (const id of ["hollyJollyRansom", "seasonsHauntings", "frostnite2019", "season11Lobby", "dungeons2019", "misfitToys"]) {
    assert.ok(eventSchedules({}).find((card) => card.id === id).ranges.some(([from, to]) => from <= Number(v1140) && Number(v1140) <= to), id);
  }
  for (const id of ["galileo1130", "galileoChallenges1130", "winterfest1131"]) {
    assert.ok(!eventSchedules({}).find((card) => card.id === id).ranges.some(([from, to]) => from <= Number(v1140) && Number(v1140) <= to), id);
  }
  assert.deepEqual(eventCard("misfitToys").ranges, [[11039906, 11265652]]);
});

test("Misfit Toys came out with 11.40: Phase3 and its first quest at quest login on 11.40 whatever the day; 11.31 has neither", () => {
  onReplay("2020-01-13T12:00:00Z", () => inBuild(v1140, () => {
    assert.ok(activeEventFlags(v1140).includes(season11WinterFest3), "out with the build (outWithBuild): never missing on it");
    assert.ok(eventQuests().includes("s11_rescuehero_quest_h1"));
  }));
  onReplay("2020-01-15T12:00:00Z", () => {
    inBuild(v1140, () => {
      const flags = activeEventFlags(v1140);
      for (const flag of [season11WinterFest3, season11WinterFest1, season11Frostnite]) assert.ok(flags.includes(flag), flag);
      for (const questId of misfitToysQuests) assert.ok(getQuest(questId), questId);
      assert.ok(getQuest("s11_reactivefetch_quest_h7"));
      assert.ok(eventQuests().includes("s11_rescuehero_quest_h1"));
      assert.ok(eventQuestLine(season11WinterFest3).has("s11_rescuehero_quest_h1"));
    });
    inBuild(v1131, () => {
      assert.ok(!activeEventFlags(v1131).includes(season11WinterFest3));
      assert.ok(!eventQuests().includes("s11_rescuehero_quest_h1"));
    });
  });
});

test("Frostnite 2019's last three weeks are 11.40's: Special Delivery from 16 January while 11.31 stays on Superheated", () => {
  onReplay("2020-01-15T12:00:00Z", (moment) => {
    inBuild(v1140, () => {
      assert.equal(frostnite2019WeekNow(moment("2020-01-15T12:00:00Z")).name, "Superheated");
      assert.equal(frostnite2019WeekNow(moment("2020-01-16T12:00:00Z")).name, "Special Delivery");
      assert.equal(frostnite2019WeekNow(moment("2020-01-24T12:00:00Z")).name, "Top It Off");
      assert.equal(frostnite2019WeekNow(moment("2020-02-01T12:00:00Z")).name, "Final Frost");
    });
    inBuild(v1131, () => assert.equal(frostnite2019WeekNow(moment("2020-02-01T12:00:00Z")).name, "Superheated", "11.31's data has quests for four weeks"));
  });
});

test("11.40's user search: Epic display names by prefix, the exact one first, mutual friends, no blockers, no other platform", async () => {
  const backend = await startBackend();
  try {
    const asker = await userLogin(backend.port, "Toyseeker");
    const exact = await userLogin(backend.port, "Teddy");
    const longer = await userLogin(backend.port, "TeddyBear");
    const blocker = await userLogin(backend.port, "TeddyGrump");
    const pal = await userLogin(backend.port, "Jilly");
    const befriend = async (a, b) => {
      assert.equal((await post(backend.port, `/friends/api/v1/${a.accountId}/friends/${b.accountId}`, a.token)).status, 204);
      assert.equal((await post(backend.port, `/friends/api/v1/${b.accountId}/friends/${a.accountId}`, b.token)).status, 204);
    };
    await befriend(asker, pal);
    await befriend(longer, pal);
    assert.equal((await post(backend.port, `/friends/api/v1/${blocker.accountId}/blocklist/${asker.accountId}`, blocker.token)).status, 204);
    const headers = { "User-Agent": userAgent1140, Authorization: `bearer ${asker.token}` };
    const search = async (query, path = "/api/v1/search") => {
      const response = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: `${path}?${query}`, headers });
      assert.equal(response.status, 200);
      return response.body;
    };
    const found = await search("prefix=teddy&platform=epic");
    assert.deepEqual(found.map(({ accountId, matchType, epicMutuals, sortPosition }) => [accountId, matchType, epicMutuals, sortPosition]),
      [[exact.accountId, "exact", 0, 0], [longer.accountId, "prefix", 1, 1]]);
    assert.deepEqual(found[1].matches, [{ value: "TeddyBear", platform: "epic" }]);
    assert.deepEqual(await search("prefix=teddy&platform=psn"), []);
    assert.deepEqual(await search("prefix=toy&platform=epic"), [], "not the asker");
    assert.equal((await search("prefix=Teddy&platform=epic", `/api/v1/search/${asker.accountId}`)).length, 2);
    assert.equal((await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/api/v1/search?prefix=teddy" })).status, 401);
    assert.throws(() => backend.unknownLog(v1140), "no request went unanswered");
  } finally {
    backend.close();
  }
});
