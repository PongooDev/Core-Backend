import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventCard } from "../src/admin/eventschedules.js";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, seasonName, versionOf } from "../src/builds/detect.js";
import { rollContents } from "../src/cardpacks/contents.js";
import { apolloIntroBuilds } from "../src/events/apollointro.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { sanitizeDatedFlags, spyGamesCalendarEvent } from "../src/events/datedflags.js";
import { dungeons2020From } from "../src/events/dungeons.js";
import { activeEventFlags, configureEvents, factionLtmMaxLevelCalendarEvent, isEventActive, lobbySeason11, lobbySeason12, lobbyStwSeason12,
  lteTechRelease1220HF, lteTechRelease1230HF, dungeons2020, deadpoolYachtCalendarEvent } from "../src/events/events.js";
import { eventDaysOf } from "../src/events/fourteendays.js";
import { ltms } from "../src/events/ltms.js";
import { lteSpyGames, spyGamesStates } from "../src/events/spygames.js";
import { athenaChallengeSchedules, athenaPlayerPerks, athenaSeason } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { athenaQuestLogin } from "../src/profiles/athena.js";
import { grant } from "../src/profiles/progress.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { findOffer } from "../src/store/catalog.js";
import { configureItemShop } from "../src/store/itemshop.js";
import { clientCommands } from "../src/services/mcp/commands/index.js";
import { dungeonsReward } from "../src/world/dungeons.js";

// Fortnite 12.30 (CL-12624643, Update v12.30, 31 March 2020), Chapter 2 Season 2's last Spy Games build before 12.40, on its own
// data (gamedata/12624643).
const v1230 = "12624643";
const v1221 = "12353830";
const lower = (id) => id.toLowerCase();
const at = (iso) => new Date(iso);
const withConfig = (config, run) => {
  configureEvents(config);
  try {
    return run();
  } finally {
    configureEvents(null);
  }
};
const season12Config = (dated = {}) => ({ mode: "auto", seasonStarts: { 12: "2020-02-20" }, datedFlags: sanitizeDatedFlags(dated) });
// Season 12's replay set so that the real clock stands at a day of Epic's season.
const onReplay = (iso, run) => {
  const dayMs = 24 * 60 * 60 * 1000;
  const days = Math.floor((Date.parse(iso) - Date.parse("2020-02-20T00:00:00.000Z")) / dayMs);
  const start = Math.floor(Date.now() / dayMs) * dayMs - days * dayMs;
  configureItemShop({ mode: "fnbr", seasonStarts: { 12: new Date(start).toISOString() } });
  configureEvents({ mode: "auto", seasonStarts: { 12: new Date(start).toISOString() } });
  try {
    return run();
  } finally {
    configureEvents(null);
    configureItemShop(null);
  }
};

test("12.30 is CL-12624643 on its own data, still Chapter 2 Season 2, selling 12.21's Battle Pass offers", () => {
  assert.equal(versionOf(v1230), "12.30");
  assert.deepEqual(allowedBuildList(["12.30"]), [v1230]);
  assert.equal(dataBuild(v1230), v1230);
  assert.equal(dataBuild(v1221), v1221, "12.21 keeps its own data");
  assert.equal(releasedOn(v1230), Date.UTC(2020, 2, 31));
  assert.equal(seasonName(12), "Chapter 2 Season 2 (12.00 – 12.30)");
  const season = inBuild(v1230, athenaSeason);
  assert.deepEqual([season.seasonNumber, season.storefront, season.numBookLevels], [12, "BRSeason12", 100]);
  // 12.30's season holds BattlePassOfferIds arrays; the first of each is 12.21's single id.
  assert.deepEqual([season.battlePassOfferId, season.battlePassLevelOfferId],
    inBuild(v1221, () => [athenaSeason().battlePassOfferId, athenaSeason().battlePassLevelOfferId]));
  assert.ok(season.battlePassOfferId && season.battlePassLevelOfferId);
  const schedules = inBuild(v1230, athenaChallengeSchedules);
  assert.equal(schedules.schedule_ltm_s12_spygames.eventName, lteSpyGames);
  assert.equal(schedules.season12_schedule_event_peelyspy.eventName, lobbySeason12, "Agent Peely's spy license");
  assert.equal(schedules.season12_donutyachtchallenge_schedule.eventName, lobbySeason12, "Deadpool's yacht challenge");
});

test("12.30's lobby flags: LobbySeason11, LobbySeason12 and Save the World's LobbyStW.Season12; the Peely and yacht days counted", () => {
  withConfig({ mode: "auto" }, () => {
    const flags = activeEventFlags(v1230);
    for (const flag of [lobbySeason11, lobbySeason12, lobbyStwSeason12]) assert.ok(flags.includes(flag), flag);
    assert.ok(!activeEventFlags(v1221).includes(lobbyStwSeason12), "12.21's paks have no LobbyStW.Season12");
  });
  const day = (iso) => withConfig(season12Config(), () => inBuild(v1230, () => eventDaysOf(lobbySeason12, at(iso))));
  assert.equal(day("2020-04-03T12:00:00Z"), 43);
  assert.equal(day("2020-04-06T12:00:00Z"), 46);
});

test("12.30's Spy Games factions reach 26, or 33 under its own hotfix flag; 12.21 keeps 10 and 18", () => {
  const caps = (build) => inBuild(build, () => athenaPlayerPerks()["PlayerTech:ptid_spyteam_01"].levelCaps
    .map(({ levelCap, eventFlag }) => [levelCap, eventFlag || null]).sort((a, b) => a[0] - b[0]));
  assert.deepEqual(caps(v1230), [[26, null], [33, lteTechRelease1230HF]]);
  assert.deepEqual(caps(v1221), [[10, null], [18, lteTechRelease1220HF]]);
  withConfig({ mode: "auto" }, () => {
    const flags = activeEventFlags(v1230);
    for (const flag of [lteTechRelease1230HF, factionLtmMaxLevelCalendarEvent]) assert.ok(flags.includes(flag), flag);
    assert.ok(!flags.includes(lteTechRelease1220HF), "12.30's paks have no 12.20 hotfix flag");
  });
  assert.deepEqual(eventCard("techRelease1230").ranges, [[12624643, 12624643]]);
});

test("12.30's calendar has DPY01 (Deadpool on The Yacht, Meowscles at the Box Factory); 12.21's doesn't", () => {
  withConfig({ mode: "auto" }, () => {
    assert.ok(activeEventFlags(v1230).includes(deadpoolYachtCalendarEvent));
    assert.ok(!activeEventFlags(v1221).includes(deadpoolYachtCalendarEvent));
  });
  assert.deepEqual(eventCard("deadpoolYacht1230").ranges, [[12624643, 12624643]]);
});

test("12.30's playlists: 12.21's, the Chapter 2 intro, Knockout's Original days to 12.40's; Infiltration's copies not served", () => {
  assert.ok(apolloIntroBuilds.includes(Number(v1230)));
  assert.deepEqual(buildPlaylists[v1230], buildPlaylists[v1221]);
  const ltm = (id) => ltms.find((entry) => entry.id === id);
  const on = (id, build) => {
    const [first, last] = ltm(id).builds;
    return Number(first) <= Number(build) && Number(build) <= Number(last);
  };
  for (const id of ["teamRumbleSeason12", "arenaSolo", "arenaSquads", "creative", "tutorial", "battleLab", "operationDropzone", "operationKnockout",
    "tournamentS12Solo"]) assert.ok(on(id, v1230), id);
  assert.ok(ltm("operationKnockout").original.some(({ builds, start, end }) => builds[0] === Number(v1230) && start === "2020-03-31" && end === "2020-04-14"));
  assert.ok(!ltms.some((entry) => /infiltration/i.test(entry.playlistName ?? "")));
});

test("Spy Games carries on in 12.30; the admin card covers it", () => {
  const on = (iso, build) => withConfig(season12Config(), () => (spyGamesStates(at(iso), build)[0]?.events ?? []).map(({ eventType }) => eventType).sort());
  assert.deepEqual(on("2020-04-05T12:00:00Z", v1230), [lteSpyGames, spyGamesCalendarEvent].sort());
  assert.deepEqual(eventCard("spyGames1221").ranges, [[12353830, 12624643]]);
});

const withSession = (build, run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-1230-"));
  try {
    return inBuild(build, () => run(openSession(createProfileStore(dir), "a1230000000000000000000000000001")));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};

// Core-Backend #565: leaving Maya's screen, 12.30's client sends her colour pick as the FLinearColor's raw bits
// ("%08X%08X%08X%08X", 0xFFFF800923337EC0), 32 digits where 12.00 to 12.21 send an FColor's 8; both are kept.
test("12.30's Maya: SetRewardGraphConfig keeps the 32-digit RichColor entry; 12.21's 8-digit one still passes", () => {
  const defaults = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10"].map((tier) => `ERG.Node.Tier${tier}.0`);
  const pickState = (build, colour) => withSession(build, (session) => {
    athenaQuestLogin(session);
    const run = (command, body) => clientCommands[command]({ req: { body }, session, profileId: "athena" });
    const graph = () => Object.entries(session.profile("athena").profile.items)
      .find(([, item]) => item.templateId.toLowerCase() === "athenarewardgraph:s12_heroselections");
    const state = [...defaults, `Cosmetics.Variant.Channel.RichColor:${colour}`];
    run("SetRewardGraphConfig", { state, rewardGraphId: graph()[0] });
    assert.deepEqual(graph()[1].attributes.player_state, state);
    assert.throws(() => run("SetRewardGraphConfig", { state: [...defaults, `Cosmetics.Variant.Channel.RichColor:${colour}0`], rewardGraphId: graph()[0] }),
      /isn't a node/);
  });
  pickState(v1230, "3F8000003E4CCCCD000000003F800000");
  pickState(v1230, "00000000000000000000000000000000");
  pickState(v1221, "FF8000FF");
});

test("12.30's Dungeons from 3 April 2020: EventFlag.Starlight, the Pirate Llama for 500 Adventure Tickets, the 5-power rewards pack", () => {
  assert.equal(dungeons2020From, "2020-04-03T00:00:00.000Z");
  onReplay("2020-04-02T12:00:00Z", () => inBuild(v1230, () => {
    assert.equal(isEventActive(dungeons2020), false, "not before 3 April");
    assert.equal(findOffer("core_event_pirate2020_llama"), undefined);
  }));
  onReplay("2020-04-05T12:00:00Z", () => {
    inBuild(v1230, () => {
      assert.ok(isEventActive(dungeons2020));
      assert.ok(activeEventFlags(v1230).includes("EventFlag.Starlight"));
      const llama = findOffer("core_event_pirate2020_llama");
      assert.deepEqual([llama?.templateId, llama?.price, llama?.currencySubType],
        ["CardPack:cardpack_event_persistent_pirate", 500, "AccountResource:eventcurrency_adventure"]);
      const items = rollContents("CardPack:cardpack_event_persistent_pirate").map(({ templateId }) => lower(templateId));
      assert.ok(items.some((id) => /pirate|flintlock/.test(id)), JSON.stringify(items));
      const inner = rollContents("CardPack:cardpack_event_persistent_pirate_sr").map(({ templateId }) => lower(templateId));
      assert.ok(inner.length === 1 && /pirate|flintlock/.test(inner[0]) && inner[0].includes("_sr_"), JSON.stringify(inner));
      assert.deepEqual(dungeonsReward("Mission_Select_StarlightPL5_T01"), { itemType: "CardPack:zcp_starlightpl5_t01", quantity: 1 });
    });
    inBuild(v1221, () => assert.equal(isEventActive(dungeons2020), false, "12.21 has no 2020 Dungeons"));
  });
  inBuild(v1221, () => assert.deepEqual(dungeonsReward("Mission_Select_StarlightPL5_T01"), { itemType: "CardPack:zcp_starlightpl1_t01", quantity: 1 }));
});

test("12.30's Campaign_Event_Currency quest rewards are Adventure Tickets; 12.21's are left as they were", () => {
  const held = (session, templateId) => Object.values(session.profile("profile0").profile.items)
    .filter((item) => lower(item.templateId) === lower(templateId)).reduce((sum, item) => sum + (item.quantity ?? 0), 0);
  withSession(v1230, (session) => {
    grant(session, "AccountResource:Campaign_Event_Currency", 40);
    assert.equal(held(session, "AccountResource:eventcurrency_adventure"), 40);
    assert.equal(held(session, "AccountResource:campaign_event_currency"), 0);
  });
  withSession(v1221, (session) => {
    grant(session, "AccountResource:Campaign_Event_Currency", 40);
    assert.equal(held(session, "AccountResource:eventcurrency_adventure"), 0);
  });
});
