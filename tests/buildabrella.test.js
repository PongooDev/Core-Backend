import { test } from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { inBuild } from "../src/builds/context.js";
import { eventDaysOf } from "../src/events/fourteendays.js";
import { lobbySeason13 } from "../src/events/events.js";
import { configureItemShop } from "../src/store/itemshop.js";
import { athenaChallengeBundles, athenaRewardGraphs } from "../src/gamedata/athena.js";
import { advanceAthenaObjectives, athenaQuestLogin, seasonRewardFunctions } from "../src/profiles/athena.js";
import { configureChallenges, seasonEventStart, weekPlan } from "../src/profiles/challenges.js";
import { buyBattlePass, buyTiers } from "../src/profiles/seasons.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { send, startBackend, userLogin } from "./helpers.js";

// The Build-A-Brella (13.00 to 13.40, AthenaRewardGraph:S13_UmbrellaSelections) as 13.40's client drives it: a choice opens
// its node (UnlockRewardNode, a colour with its 32 digits as rewardCfg, 0x56A8390); leaving the screen saves the picks
// (SetRewardGraphConfig, a colour as "<node tag>:<32 digits>", 0x56CB890) and reads them back from the umbrella's variants.
const builds = { "13.00": "13649278", "13.20": "13777676", "13.30": "13884634", "13.40": "14113327" };
const graphTemplate = "athenarewardgraph:s13_umbrellaselections";
const umbrellaTemplate = "athenaglider:umbrella_buildabrella";
const red = "3F800000000000000000000000000000";
const green = "000000003F800000000000003F800000";
const blue = "00000000000000003F8000003F800000";
// The colour nodes' channels: trail, topper, shaft, canopy, handle, second canopy colour.
const colourChannels = { "05": "RichColor", "06": "RichColor4", "07": "RichColor3", "08": "RichColor2", "09": "RichColor5", 10: "RichColor6" };
const colourNodes = Object.keys(colourChannels).sort().map((tier) => `ERG.Node.Tier${tier}.0`);
// The later colours' challenges are unfinished stand-ins on 13.00 (07 to 10) and 13.20 (10), which Core doesn't give.
const lastColour = { "13.00": 6, "13.20": 9, "13.30": 10, "13.40": 10 };
const shapes = ["ERG.Node.Tier01.2", "ERG.Node.Tier02.3", "ERG.Node.Tier03.10", "ERG.Node.Tier04.8"];

const clientOf = (backend, player, version) => async (command, body = {}) => {
  const response = await send({ host: "127.0.0.1", port: backend.port, method: "POST",
    path: `/fortnite/api/game/v2/profile/${player.accountId}/client/${command}?profileId=athena&rvn=-1`,
    headers: { "User-Agent": `game=Fortnite, engine=UE4, build=++Fortnite+Release-${version}-CL-${builds[version]}`,
      "Content-Type": "application/json", Authorization: `bearer ${player.token}` } }, JSON.stringify(body));
  return { status: response.status, profile: response.body?.profileChanges?.[0]?.profile };
};
const itemOf = (profile, templateId) => Object.entries(profile.items).find(([, item]) => item.templateId.toLowerCase() === templateId);
const activeOf = (profile, channel) => itemOf(profile, umbrellaTemplate)[1].attributes.variants.find((entry) => entry.channel === channel)?.active;

// The account's stored profile changed between two runs of the backend.
const stored = (backend, player, version, run) => inBuild(builds[version], () => {
  const session = openSession(createProfileStore(backend.dataDir), player.accountId);
  run(session);
  session.commit();
});
// The Battle Pass with every tier (the umbrella and the five shape and trail keys) and the five colour challenges done.
const everythingEarned = (session) => {
  configureChallenges({ challengesAllUnlocked: true });
  try {
    athenaQuestLogin(session);
    buyBattlePass(session, seasonRewardFunctions());
    buyTiers(session, 99, seasonRewardFunctions());
    athenaQuestLogin(session);
    advanceAthenaObjectives(session, ["06", "07", "08", "09", "10"].map((quest) => ({ statName: `quest_s13_buildabrella_${quest}`, count: 500 })));
  } finally {
    configureChallenges({});
  }
};

for (const version of Object.keys(builds)) {
  const nodes = colourNodes.filter((node) => Number(node.slice(13, 15)) <= lastColour[version]);
  const channels = nodes.map((node) => colourChannels[node.slice(13, 15)]);
  test(`${version}'s Build-A-Brella keeps every choice and colour through the leave, the locker and a new login`, async () => {
    let backend = await startBackend();
    try {
      const player = await userLogin(backend.port, "Brella");
      backend = await backend.restart({ beforeStart: () => stored(backend, player, version, everythingEarned) });
      let run = clientOf(backend, await userLogin(backend.port, "Brella"), version);
      let profile = (await run("QueryProfile")).profile;
      const [graphId, graph] = itemOf(profile, graphTemplate);
      assert.equal(graph.attributes.reward_graph_purchased, true);
      const [umbrellaId] = itemOf(profile, umbrellaTemplate);

      for (const nodeId of shapes) assert.equal((await run("UnlockRewardNode", { nodeId, rewardGraphId: graphId, rewardCfg: "" })).status, 200, nodeId);
      for (const nodeId of nodes) {
        ({ profile } = await run("UnlockRewardNode", { nodeId, rewardGraphId: graphId, rewardCfg: red }));
        assert.equal(activeOf(profile, colourChannels[nodeId.slice(13, 15)]), `RichColor.${red}`, `${nodeId}'s colour comes with the unlock`);
      }

      const save = async (colour) => {
        const state = [...shapes, ...nodes.map((node) => `${node}:${colour}`)];
        const saved = await run("SetRewardGraphConfig", { state, rewardGraphId: graphId });
        assert.equal(saved.status, 200);
        assert.deepEqual(itemOf(saved.profile, graphTemplate)[1].attributes.player_state, state);
        return saved.profile;
      };
      const shows = (held, colour, when) => {
        assert.deepEqual(["Mesh", "Progressive", "Parts", "Material"].map((channel) => activeOf(held, channel)), ["Stage3", "Stage14", "Mat11", "Mat20"], when);
        for (const channel of channels) assert.equal(activeOf(held, channel), `RichColor.${colour}`, `${channel} ${when}`);
      };
      shows(await save(green), green, "after the leave");
      shows(await save(blue), blue, "after a second colour");

      // The locker equips it and sends the colours it read back.
      const locker = profile.stats.attributes.loadouts[0];
      ({ profile } = await run("SetCosmeticLockerSlot", { lockerItem: locker, category: "Glider", itemToSlot: umbrellaId, slotIndex: 0,
        variantUpdates: [{ channel: "RichColor4", active: `RichColor.${blue}`, owned: [] }, { channel: "RichColor", active: "RichColor.", owned: [] }] }));
      assert.equal(profile.stats.attributes.favorite_glider, umbrellaId);
      shows(profile, blue, "in the locker");
      shows(await save(green), green, "changed again after the locker");

      backend = await backend.restart();
      run = clientOf(backend, await userLogin(backend.port, "Brella"), version);
      await run("ClientQuestLogin");
      shows((await run("QueryProfile")).profile, green, "after a new login");
    } finally {
      backend.close();
    }
  });
}

test("A Build-A-Brella colour that isn't unlocked is left out, the rest is saved", async () => {
  const backend = await startBackend();
  try {
    const run = clientOf(backend, await userLogin(backend.port, "Fresh"), "13.40");
    await run("ClientQuestLogin");
    const { profile } = await run("QueryProfile");
    const [graphId] = itemOf(profile, graphTemplate);
    const defaults = ["01", "02", "03", "04"].map((tier) => `ERG.Node.Tier${tier}.0`);
    const saved = await run("SetRewardGraphConfig", { state: [...defaults, `ERG.Node.Tier08.0:${red}`], rewardGraphId: graphId });
    assert.equal(saved.status, 200);
    assert.deepEqual(itemOf(saved.profile, graphTemplate)[1].attributes.player_state, defaults);
    assert.equal((await run("UnlockRewardNode", { nodeId: "ERG.Node.Tier08.0", rewardGraphId: graphId, rewardCfg: red })).status, 400, "no key");
    assert.equal((await run("SetRewardGraphConfig", { state: [`ERG.Node.Tier08.0:${red}0`], rewardGraphId: graphId })).status, 400);
  } finally {
    backend.close();
  }
});

test("Colours saved before Core put them on the umbrella are on it after the quest login; a later one stays", async () => {
  let backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Earlier");
    backend = await backend.restart({ beforeStart: () => stored(backend, player, "13.40", (session) => {
      everythingEarned(session);
      const { items } = session.profile("athena").profile;
      const find = (templateId) => Object.values(items).find((item) => item.templateId.toLowerCase() === templateId);
      find(graphTemplate).attributes.player_state = [`ERG.Node.Tier07.0:${green}`, `ERG.Node.Tier08.0:${green}`, `ERG.Node.Tier09.0:${green}`];
      find(umbrellaTemplate).attributes.variants.push({ channel: "RichColor2", active: "RichColor", owned: ["RichColor"] },
        { channel: "RichColor3", active: `RichColor.${blue}`, owned: ["RichColor"] });
    }) });
    const run = clientOf(backend, await userLogin(backend.port, "Earlier"), "13.40");
    await run("ClientQuestLogin");
    const { profile } = await run("QueryProfile");
    assert.equal(activeOf(profile, "RichColor2"), `RichColor.${green}`);
    assert.equal(activeOf(profile, "RichColor3"), `RichColor.${blue}`);
    assert.equal(activeOf(profile, "RichColor5"), undefined, "not unlocked");
  } finally {
    backend.close();
  }
});

test("Every Build-A-Brella node has a channel; the colours have the six RichColor ones", () => {
  for (const build of Object.values(builds)) {
    const { nodes } = inBuild(build, athenaRewardGraphs).s13_umbrellaselections;
    assert.equal(nodes.length, 44);
    assert.deepEqual(nodes.filter(({ node }) => Number(node.slice(13, 15)) >= 5).map(({ node }) => node).sort(), colourNodes);
  }
});

// The Build-A-Brella's challenges ("01" to "10") a new account with the Battle Pass holds after its quest login.
const challengesHeld = (version, settings) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-brella-"));
  configureChallenges(settings);
  try {
    return inBuild(builds[version], () => {
      const session = openSession(createProfileStore(dataDir), "brellatest");
      athenaQuestLogin(session);
      buyBattlePass(session, seasonRewardFunctions());
      athenaQuestLogin(session);
      return Object.values(session.profile("athena").profile.items).map(({ templateId }) => /^quest:quest_s13_buildabrella_(\d+)$/i.exec(templateId)?.[1])
        .filter(Boolean).sort();
    });
  } finally {
    configureChallenges(undefined);
    fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};

const heldChallenges = (version, settings) => challengesHeld(version, settings).length;

// Quest_S13_BuildABrella_06 to _10 (the last five colours' keys) come DaysFromEventStart 11, 18, 25, 32 and 39 (13.40: 37) of LobbySeason13.
test("The Build-A-Brella's colour challenges come on the season's weeks, at least on the build's release day", () => {
  const dayOf = (version, seasonDay) => inBuild(builds[version], () => {
    configureItemShop({ mode: "fnbr", seasonStarts: { 13: "2026-06-17" } });
    try {
      return eventDaysOf(lobbySeason13, new Date(Date.UTC(2026, 5, 17 + seasonDay, 12)));
    } finally {
      configureItemShop(null);
    }
  });
  assert.equal(dayOf("13.00", 0), 3, "the weeks count from 14 June, three days before the season");
  assert.equal(dayOf("13.00", 8), 11, "Week 2 and the first colour challenge, 25 June");
  assert.equal(dayOf("13.40", 0), 52, "5 August");
  assert.equal(inBuild("13498980", () => eventDaysOf(lobbySeason13)), null, "not Season 12's");
});

test("13.00 and 13.20 don't give the colour challenges Epic hadn't finished, however late the season", () => {
  for (const [version, count] of [["13.00", 6], ["13.20", 9], ["13.30", 10]]) {
    const start = new Date(Date.now() - 50 * 86400000).toISOString().slice(0, 10);
    configureItemShop({ mode: "fnbr", seasonStarts: { 13: start } });
    try {
      assert.equal(heldChallenges(version, {}), count, version);
    } finally {
      configureItemShop(null);
    }
  }
});

test("13.40 gives every colour challenge at the first login; the admin's weekly settings hold them back", () => {
  const interval = { mode: "interval", startDate: new Date().toISOString().slice(0, 10), intervalDays: 7 };
  for (const [settings, count] of [[{}, 10], [{ challengesAllUnlocked: true }, 10], [{ challengeUnlock: { season13: interval } }, 5]]) {
    assert.equal(heldChallenges("13.40", settings), count, JSON.stringify(settings));
  }
});

// 13.40's screen (0x56D04D0) shows a colour whose challenge isn't held as "unlocks in" UnlockValue days less the time since the
// event's activeSince (0x1F015D0), a time below 0 included.
const dayMs = 86400000;
const timesLeft = (version, activeSince, now) => inBuild(builds[version], () => athenaChallengeBundles().questbundle_s13_buildabrella.quests
  .filter(({ unlockType }) => unlockType === "DaysFromEventStart")
  .map(({ quest, unlockValue }) => ({ quest: quest.slice(-2), days: unlockValue, left: unlockValue * dayMs - (now - activeSince) })));

test("The Build-A-Brella's locked colours count down to the day Core gives their challenge, whatever the weekly settings", () => {
  const today = new Date().toISOString().slice(0, 10);
  const daysAgo = (days) => new Date(Date.now() - days * dayMs).toISOString().slice(0, 10);
  const season13 = (settings) => ({ challengeUnlock: { season13: settings } });
  const settings = {
    "original dates": {},
    "a week every 7 days from today": season13({ mode: "interval", startDate: today, intervalDays: 7 }),
    "a week every day, three days in": season13({ mode: "interval", startDate: daysAgo(3), intervalDays: 1 }),
    "a week every 30 days": season13({ mode: "interval", startDate: today, intervalDays: 30 }),
    "all by hand": { challengesAllUnlocked: true },
    "three weeks by hand": season13({ mode: "manual", manualWeeks: 3 }),
    "original dates, two weeks available": season13({ mode: "original", weeksAvailable: 2 })
  };
  try {
    for (const version of ["13.00", "13.40"]) {
      for (const [name, setting] of Object.entries(settings)) {
        for (const replay of name.startsWith("original") ? [0, 20, 50] : [0]) {
          configureItemShop({ mode: "fnbr", seasonStarts: { 13: daysAgo(replay) } });
          const label = `${version}, season day ${replay}, ${name}`;
          const held = challengesHeld(version, setting);
          configureChallenges(setting);
          const now = Date.now();
          const since = inBuild(builds[version], () => seasonEventStart(lobbySeason13, new Date(now)));
          configureChallenges(undefined);
          assert.ok(since <= now, label);
          for (const { quest, days, left } of timesLeft(version, since, now)) {
            assert.equal(held.includes(quest), left <= 0, `${label}: challenge ${quest}`);
            if (left > 0) assert.ok(left <= days * dayMs, `${label}: challenge ${quest}`);
          }
        }
      }
    }
    configureItemShop({ mode: "fnbr", seasonStarts: { 13: today } });
    const held = (setting, version = "13.40") => challengesHeld(version, setting).join(" ");
    assert.equal(held(settings["original dates"]), "01 02 03 04 05 06 07 08 09 10", "13.40 came out after all five days");
    assert.equal(held(settings["three weeks by hand"]), "01 02 03 04 05 06 07");
    assert.equal(held(settings["original dates, two weeks available"]), "01 02 03 04 05 06");
    // A week from now by the interval, the same moment as Week 2.
    configureChallenges(settings["a week every 7 days from today"]);
    inBuild(builds["13.40"], () => {
      const now = new Date();
      const [first] = timesLeft("13.40", seasonEventStart(lobbySeason13, now), now.getTime());
      assert.equal(now.getTime() + first.left, Date.parse(weekPlan(now).weeks[1].unlocksAt));
    });
  } finally {
    configureChallenges(undefined);
    configureItemShop(null);
  }
});

test("The timeline sends the Build-A-Brella's event with the day it began", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "BrellaDays");
    for (const [version, lastDay] of [["13.00", 11], ["13.40", 37]]) {
      const timeline = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/calendar/v1/timeline",
        headers: { "User-Agent": `game=Fortnite, engine=UE4, build=++Fortnite+Release-${version}-CL-${builds[version]}`, Authorization: `bearer ${player.token}` } });
      assert.equal(timeline.status, 200);
      for (const { activeEvents } of timeline.body.channels["client-events"].states) {
        const days = (Date.now() - Date.parse(activeEvents.find(({ eventType }) => eventType === lobbySeason13).activeSince)) / dayMs;
        assert.ok(version === "13.40" ? days >= 52 && days < 100 : days >= 0 && days < lastDay + 1, `${version}: ${days}`);
      }
    }
  } finally {
    backend.close();
  }
});
