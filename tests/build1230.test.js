import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventCard, eventSchedules, scheduleEventPatch } from "../src/admin/eventschedules.js";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, seasonName, versionOf } from "../src/builds/detect.js";
import { rollContents } from "../src/cardpacks/contents.js";
import { apolloIntroBuilds } from "../src/events/apollointro.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { datedEvent, sanitizeDatedFlags, shiftedDatedSchedule, spyGamesCalendarEvent } from "../src/events/datedflags.js";
import { deadpoolTakeoverStates, defaultDonutShop, donutBattleBus, donutFlag, donutShopOn, sanitizeDonutShop } from "../src/events/donutshop.js";
import { dungeons2020From } from "../src/events/dungeons.js";
import { activeEventFlags, configureEvents, factionLtmMaxLevelCalendarEvent, isEventActive, lobbySeason11, lobbySeason12, lobbyStwSeason12,
  lteTechRelease1220HF, lteTechRelease1230HF, dungeons2020, deadpoolYachtCalendarEvent } from "../src/events/events.js";
import { eventDaysOf } from "../src/events/fourteendays.js";
import { ltms } from "../src/events/ltms.js";
import { lteSpyGames, spyGamesStates } from "../src/events/spygames.js";
import { athenaChallengeBundles, athenaChallengeSchedules, athenaPlayerPerks, athenaSeason, getAthenaQuest } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { advanceAthenaObjectives, athenaQuestLogin, punchCardPunches, punchCardTemplateId, punchCurveValue, punchMedals, seasonRewardFunctions } from "../src/profiles/athena.js";
import { challengeSeasonBegin, configureChallenges, eventPlan } from "../src/profiles/challenges.js";
import { grant } from "../src/profiles/progress.js";
import { buyBattlePass } from "../src/profiles/seasons.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { applyVariantUpdates } from "../src/profiles/variants.js";
import { findOffer } from "../src/store/catalog.js";
import { configureItemShop } from "../src/store/itemshop.js";
import { clientCommands } from "../src/services/mcp/commands/index.js";
import { dynamicBackgroundsFor } from "../src/services/content/pages.js";
import { post, send, startBackend, userLogin } from "./helpers.js";
import { dungeonsReward } from "../src/world/dungeons.js";

// Fortnite 12.30 (CL-12624643, Update v12.30, 31 March 2020), Chapter 2 Season 2's last Spy Games build before 12.40, on its own
// data (gamedata/12624643), and the earlier CL-12493283 (Core-Launcher #32), whose paks Core has no copy of, on it.
const v1230 = "12624643";
const v1230Early = "12493283";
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
  assert.equal(versionOf(v1230Early), "12.30");
  assert.deepEqual(allowedBuildList(["12.30"]).sort(), [v1230Early, v1230]);
  assert.equal(dataBuild(v1230), v1230);
  assert.equal(dataBuild(v1230Early), v1230, "CL-12493283 plays on CL-12624643's data, not 12.21's");
  assert.equal(releasedOn(v1230Early), Date.UTC(2020, 2, 31));
  assert.equal(dataBuild(v1221), v1221, "12.21 keeps its own data");
  assert.equal(releasedOn(v1230), Date.UTC(2020, 2, 31));
  assert.equal(seasonName(12), "Chapter 2 Season 2 (12.00 – 12.61)");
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
  assert.deepEqual(eventCard("techRelease1230").ranges, [[12493283, 12624643]]);
});

test("12.30's calendar has DPY01 (Deadpool on The Yacht, Meowscles at the Box Factory); 12.21's doesn't", () => {
  withConfig({ mode: "auto" }, () => {
    assert.ok(activeEventFlags(v1230).includes(deadpoolYachtCalendarEvent));
    assert.ok(!activeEventFlags(v1221).includes(deadpoolYachtCalendarEvent));
  });
  assert.deepEqual(eventCard("deadpoolYacht1230").ranges, [[12493283, 13498980]]);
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
  assert.ok(ltm("operationKnockout").original.some(({ builds, start, end }) => builds[0] === Number(v1230Early) && builds[1] === Number(v1230) && start === "2020-03-31" && end === "2020-04-14"));
  assert.ok(!ltms.some((entry) => /infiltration/i.test(entry.playlistName ?? "") && on(entry.id, v1230)), "Infiltration is 12.60's");
});

test("Spy Games carries on in 12.30; the admin card covers it", () => {
  const on = (iso, build) => withConfig(season12Config(), () => (spyGamesStates(at(iso), build)[0]?.events ?? []).map(({ eventType }) => eventType).sort());
  assert.deepEqual(on("2020-04-05T12:00:00Z", v1230), [lteSpyGames, spyGamesCalendarEvent].sort());
  assert.deepEqual(eventCard("spyGames1221").ranges, [[12353830, 13498980]]);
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

// Area DN (accuracy, for #565): the colour is also Maya's RichColor style on her item, "RichColor.<hex>", which 12.30's item
// reader (0xFFFF80092027A3E0) turns into the channel's CustomData for the locker, the screen's reload and the match; the
// locker's save sends it back with owned [] (0xFFFF8009231429F0), which is taken.
test("Maya's colour pick is her outfit's RichColor style on 12.30 (32 digits) and 12.21 (8), and the locker keeps it", () => {
  const mayaId = "athenacharacter:cid_695_athena_commando_f_desertopscamo";
  const defaults = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10"].map((tier) => `ERG.Node.Tier${tier}.0`);
  const pick = (build, colour, next, pass = true) => withSession(build, (session) => {
    athenaQuestLogin(session);
    if (pass) {
      buyBattlePass(session, seasonRewardFunctions());
      athenaQuestLogin(session);
    }
    const run = (command, body) => clientCommands[command]({ req: { body }, session, profileId: "athena" });
    const items = () => Object.entries(session.profile("athena").profile.items);
    const graphId = items().find(([, item]) => item.templateId.toLowerCase() === "athenarewardgraph:s12_heroselections")[0];
    const maya = () => items().find(([, item]) => item.templateId.toLowerCase() === mayaId);
    const richColor = () => maya()?.[1].attributes.variants?.find((entry) => entry.channel === "RichColor");
    run("SetRewardGraphConfig", { state: [...defaults, `Cosmetics.Variant.Channel.RichColor:${colour}`], rewardGraphId: graphId });
    if (!pass) {
      assert.equal(maya(), undefined, "no Maya without the pass: the colour stays in player_state");
      return;
    }
    assert.deepEqual(richColor(), { channel: "RichColor", active: `RichColor.${colour}`, owned: [`RichColor.${colour}`] });
    assert.ok(maya()[1].attributes.variants.some((entry) => entry.channel === "Hair"), "her other styles stay");
    run("SetRewardGraphConfig", { state: [...defaults, `Cosmetics.Variant.Channel.RichColor:${next}`], rewardGraphId: graphId });
    assert.equal(richColor().active, `RichColor.${next}`, "a new pick replaces the colour");
    run("SetRewardGraphConfig", { state: defaults, rewardGraphId: graphId });
    assert.equal(richColor().active, `RichColor.${next}`, "a save without a colour keeps it");
    applyVariantUpdates(session, maya()[0], [{ channel: "RichColor", active: `RichColor.${colour}`, owned: [] }]);
    assert.equal(richColor().active, `RichColor.${colour}`, "the locker's variantUpdates set it");
    applyVariantUpdates(session, maya()[0], [{ channel: "RichColor", active: "RichColor.nope", owned: [] }]);
    assert.equal(richColor().active, `RichColor.${colour}`, "not a colour: kept");
  });
  pick(v1230, "3F8000003E4CCCCD000000003F800000", "000000003F8000003F8000003F800000");
  pick(v1221, "FF8000FF", "00FF00FF");
  pick(v1230, "3F8000003E4CCCCD000000003F800000", "", false);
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

test("12.30's Campaign_Event_Currency quest rewards are Adventure Tickets; 12.21's Lunar Tickets", () => {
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
    assert.equal(held(session, "AccountResource:eventcurrency_lunar"), 40);
  });
});

test("Season 12's llamas for 500 Lunar Tickets: the Lunar Llama on 12.00, the Spy Llama on 12.10 to 12.21, neither from 12.30", () => {
  const lunar = "core_event_lunar2020_llama";
  const spy = "core_event_spy2020_llama";
  const sold = (build) => inBuild(build, () => [lunar, spy].filter((offerId) => findOffer(offerId)));
  assert.deepEqual(["11265652", "11556442", "11883027", v1221, v1230].map(sold), [[], [lunar], [spy], [spy], []]);
  for (const [build, offerId, pattern] of [["11556442", lunar, /dragon|^hero:/i], [v1221, spy, /^(schematic|hero):/i]]) {
    inBuild(build, () => {
      const offer = findOffer(offerId);
      assert.deepEqual([offer.price, offer.currencySubType], [500, "AccountResource:eventcurrency_lunar"]);
      for (let roll = 0; roll < 50; roll++) {
        const limited = rollContents(offer.templateId).at(-1).templateId;
        assert.match(limited, pattern);
        assert.match(limited, /_(vr|sr)_/i);
      }
    });
  }
});

// Core-Backend #566: Deadpool's Week 7 after Week 6. 12.30 gives QuestBundle_S12_Donut_W7 by date (DaysSinceEventStart 42,
// 12.21's 46), its quest at DaysFromEventStart 46; Week 6's last quest gives only the hidden W7_Dummy. The days are the
// season's clock, the calendar's seasonBegin the Deadpool screen counts its weeks from, which the admin's weekly settings move.
const athenaHeld = (session, templateId) => Object.values(session.profile("athena").profile.items).find((item) => lower(item.templateId) === lower(templateId));
const athenaQuestState = (session, questId) => athenaHeld(session, `Quest:${questId}`)?.attributes.quest_state;
const finishQuest = (session, questId) => advanceAthenaObjectives(session, getAthenaQuest(questId).objectives.map(({ name, count }) => ({ statName: name, count })));
const finishDeadpoolWeek = (session, week) => {
  finishQuest(session, `quest_s12_donut_w${week}_a`);
  finishQuest(session, `quest_s12_donut_w${week}_b`);
};
const withChallengeSettings = (settings, run) => {
  configureChallenges(settings);
  try {
    return run();
  } finally {
    configureChallenges(undefined);
  }
};
const withDeadpool = (run) => withSession(v1230, (session) => {
  athenaQuestLogin(session);
  buyBattlePass(session, seasonRewardFunctions());
  athenaQuestLogin(session);
  return run(session);
});

test("12.30's Deadpool Week 7 comes by date (day 42), its quest on day 46; Week 6's last quest gives only the hidden dummy", () => {
  inBuild(v1230, () => {
    const entries = Object.fromEntries(athenaChallengeSchedules().season12_donut_schedule.bundles.map((entry) => [entry.bundle, entry]));
    assert.deepEqual([entries.questbundle_s12_donut_w7.unlockType, entries.questbundle_s12_donut_w7.unlockValue], ["DaysSinceEventStart", 42]);
    assert.equal(entries.questbundle_s12_donut_w7_dummy.unlockType, "Manually");
    assert.deepEqual(getAthenaQuest("quest_s12_donut_w6_b").rewards.map(({ templateId }) => lower(templateId)), ["challengebundle:questbundle_s12_donut_w7_dummy"]);
    assert.deepEqual(athenaChallengeBundles().questbundle_s12_donut_w7.quests.map(({ unlockType, unlockValue }) => [unlockType, unlockValue]), [["DaysFromEventStart", 46]]);
  });
  inBuild(v1221, () => {
    const week7 = athenaChallengeSchedules().season12_donut_schedule.bundles.find((entry) => entry.bundle === "questbundle_s12_donut_w7");
    assert.equal(week7.unlockValue, 46, "12.21's Week 7 is day 46");
  });
});

test("12.30's Deadpool on the original dates: Week 7 waits for day 42 and its quest for day 46, then comes at the quest login", () => {
  withDeadpool((session) => {
    onReplay("2020-03-31T12:00:00Z", () => {
      for (let week = 1; week <= 6; week++) {
        athenaQuestLogin(session);
        finishDeadpoolWeek(session, week);
      }
      athenaQuestLogin(session);
      assert.ok(athenaHeld(session, "ChallengeBundle:questbundle_s12_donut_w7_dummy"), "Week 6's last quest gives the dummy");
      assert.equal(athenaHeld(session, "ChallengeBundle:questbundle_s12_donut_w7"), undefined, "day 40, 12.30's release");
    });
    onReplay("2020-04-02T12:00:00Z", () => {
      athenaQuestLogin(session);
      assert.ok(athenaHeld(session, "ChallengeBundle:questbundle_s12_donut_w7"), "day 42");
      assert.equal(athenaQuestState(session, "quest_s12_donut_w7_a"), undefined, "its quest is day 46's");
    });
    onReplay("2020-04-06T12:00:00Z", () => {
      athenaQuestLogin(session);
      assert.equal(athenaQuestState(session, "quest_s12_donut_w7_a"), "Active");
    });
  });
});

test("12.30's Deadpool with the weeks unlocked: Week 7 and its quest come on the season's clock, then Week 7 gives Week 8", () => {
  const settings = { challengeUnlock: { season12: { mode: "manual", manualWeeks: 10, weeksAvailable: 10 } } };
  withChallengeSettings(settings, () => withDeadpool((session) => {
    const now = new Date();
    const seasonDays = Math.floor((now.getTime() - Date.parse(challengeSeasonBegin(now))) / 86400000);
    assert.ok(seasonDays >= 46, `the client's season clock stands on day ${seasonDays}`);
    assert.ok(eventPlan("season12_donut_schedule", now, settings).parts.every((part) => part.unlocked));
    for (let week = 1; week <= 6; week++) {
      athenaQuestLogin(session);
      finishDeadpoolWeek(session, week);
    }
    athenaQuestLogin(session);
    assert.ok(athenaHeld(session, "ChallengeBundle:questbundle_s12_donut_w7"), "the Deadpool screen's Week 7 is held");
    assert.equal(athenaQuestState(session, "quest_s12_donut_w7_a"), "Active");
    finishDeadpoolWeek(session, 7);
    assert.ok(athenaHeld(session, "ChallengeBundle:questbundle_s12_donut_w8"), "Week 7's last quest gives Week 8");
    assert.ok(athenaHeld(session, "AthenaCharacter:cid_705_athena_commando_m_donut"), "Week 7's reward, the Deadpool outfit");
  }));
});

test("12.30's earlier CL-12493283 serves CL-12624643's 12.30: flags, playlists, the Pirate Llama and Adventure Tickets", () => {
  withConfig({ mode: "auto" }, () => {
    const flags = activeEventFlags(v1230Early);
    for (const flag of [lobbySeason11, lobbySeason12, lobbyStwSeason12, lteTechRelease1230HF, factionLtmMaxLevelCalendarEvent,
      deadpoolYachtCalendarEvent]) assert.ok(flags.includes(flag), flag);
    assert.ok(!flags.includes(lteTechRelease1220HF));
  });
  assert.ok(apolloIntroBuilds.includes(Number(v1230Early)));
  assert.deepEqual(buildPlaylists[v1230Early], buildPlaylists[v1230]);
  assert.ok(ltms.find((entry) => entry.id === "operationKnockout").original
    .some(({ builds, start }) => builds[0] <= Number(v1230Early) && Number(v1230Early) <= builds[1] && start === "2020-03-31"));
  onReplay("2020-04-05T12:00:00Z", () => inBuild(v1230Early, () => {
    assert.ok(isEventActive(dungeons2020));
    assert.equal(findOffer("core_event_pirate2020_llama")?.price, 500);
  }));
  withSession(v1230Early, (session) => {
    grant(session, "AccountResource:Campaign_Event_Currency", 40);
    const items = Object.values(session.profile("profile0").profile.items);
    assert.equal(items.filter((item) => lower(item.templateId) === "accountresource:eventcurrency_adventure")
      .reduce((sum, item) => sum + (item.quantity ?? 0), 0), 40);
  });
});

// The medals' punch card (CoreV2 #1139): 12.21's AthenaXPPunchCard has keys at punches 1, 4, 5, 6, 9 and 10 only, but
// the card is NumPunches long (10), so six medals leave it four short of complete, as the match's card shows. Each punch's
// XP is the curve's linear value at it: 5,000 between keys of 5,000, 10,000 at punches 5 and 10.
test("12.30's punch card has ten punches, not its curve's six keys, each punch's XP read on the curve", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-1230-"));
  try {
    inBuild(v1230, () => {
      const card = athenaSeason().punchCard;
      assert.equal(card.xp.length, 6, "the curve has six keys");
      assert.equal(punchCardPunches(card), 10);
      assert.deepEqual([1, 2, 3, 5, 7, 10].map((punch) => punchCurveValue(card.xp, punch)), [5000, 5000, 5000, 10000, 5000, 10000]);
      assert.equal(punchCurveValue(card.restedXp, 5), 5100);
      assert.equal(punchCardPunches({ ...card, punches: 12 }), 12, "the extractor's NumPunches when gamedata has it");
      const session = openSession(createProfileStore(dir), "a1230000000000000000000000000001");
      session.profile("athena");
      const seasonDay = Date.parse(challengeSeasonBegin(new Date())) + 3 * 86400000 + 3600000;
      const medals = [1, 2, 3, 4, 5, 6].map((n) => ({ templateId: `Accolades:AccoladeId_Test_${n}`, count: 1, medal: true }));
      const first = punchMedals(session, medals, seasonDay);
      assert.equal(first.punched.length, 6);
      assert.equal(first.xp, 5000 * 5 + 10000, "punches 1 to 6, the fifth 10,000");
      const list = Object.values(session.profile("athena").profile.items).find(({ templateId }) => templateId === punchCardTemplateId).attributes.medal_punch_list;
      assert.equal(list.length, 10);
      assert.equal(list.filter((slot) => slot === "").length, 4, "four punches still to go: the lobby doesn't read it complete");
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("Deadpool's shop takeover (Core-Backend #572): the admin's switch serves the vault stage FullDonut on 12.30 to 12.41 only", () => {
  const stages = (build, config) => withConfig(config, () => dynamicBackgroundsFor(build).backgrounds.backgrounds.map(({ key, stage }) => [key, stage]));
  const off = season12Config({ deadpoolTakeover1230: { mode: "off" } });
  const on = { ...off, donutShop: "on" };
  for (const build of [v1230, v1230Early, "12837456", "12905909"]) {
    assert.deepEqual(stages(build, off), [["lobby", "season12"], ["vault", "season12"]], `${build} off`);
    assert.deepEqual(stages(build, on), [["lobby", "season12"], ["vault", "FullDonut"]], `${build} on`);
  }
  assert.deepEqual(stages(v1221, on), [["lobby", "season12"], ["vault", "season12"]], "12.21's shop has no Donut stage");
  assert.deepEqual(stages("11883027", on), [["lobby", "season12"], ["vault", "season12"]]);
  assert.notEqual(withConfig(on, () => dynamicBackgroundsFor(v1230).lastModified), withConfig(off, () => dynamicBackgroundsFor(v1230).lastModified),
    "the director re-reads the section when the switch changes");

  assert.deepEqual(scheduleEventPatch({ event: "donutShop", mode: "on" }), { patch: { donutShop: "on" } });
  assert.equal(defaultDonutShop, "off");
  assert.equal(sanitizeDonutShop(" ON "), "on");
  assert.equal(sanitizeDonutShop("dates", "on"), "on");
  assert.ok(scheduleEventPatch({ event: "donutShop", mode: "dates" }).error);
  const card = (config) => eventSchedules({ config, seasonalEvents: false }).find(({ id }) => id === "donutShop");
  assert.equal(card({ mode: "auto" }).mode, "off");
  assert.equal(card({ mode: "auto", donutShop: "on" }).state.tone, "on");
  assert.equal(eventCard("donutShop").ranges[0][0], Number(v1230Early));
});

test("12.30's Deadpool takeover: his Battle Bus, supply drops and shop backdrop, 3 to 10 April, not on 12.21 or 12.40", () => {
  const flags = (iso, config = season12Config(), build = v1230) =>
    withConfig(config, () => (deadpoolTakeoverStates(at(iso), build)[0]?.events ?? []).map(({ eventType }) => eventType).sort());
  const both = [donutFlag, donutBattleBus].sort();
  for (const build of [v1230, v1230Early]) {
    assert.deepEqual(flags("2020-04-03T13:59:00Z", season12Config(), build), []);
    assert.deepEqual(flags("2020-04-03T14:00:00Z", season12Config(), build), both);
    assert.deepEqual(flags("2020-04-10T13:59:00Z", season12Config(), build), both);
    assert.deepEqual(flags("2020-04-10T14:00:00Z", season12Config(), build), []);
  }
  for (const build of [v1221, "12837456"]) assert.deepEqual(flags("2020-04-05T12:00:00Z", season12Config(), build), [], build);
  assert.deepEqual(flags("2020-04-05T12:00:00Z", season12Config({ deadpoolTakeover1230: { mode: "off" } })), []);

  const shop = (iso, config = season12Config()) => withConfig(config, () => donutShopOn(config, v1230, at(iso)));
  assert.equal(shop("2020-04-05T12:00:00Z"), true);
  assert.equal(shop("2020-04-12T12:00:00Z"), false);
  const now = new Date();
  const schedule = shiftedDatedSchedule(datedEvent("deadpoolTakeover1230"), { startAt: new Date(now.getTime() - 60 * 60 * 1000).toISOString() });
  const running = season12Config({ deadpoolTakeover1230: { mode: "custom", schedule } });
  assert.deepEqual(flags(now.toISOString(), running), both, "the admin's times");
  assert.equal(withConfig(running, () => dynamicBackgroundsFor(v1230)).backgrounds.backgrounds.find(({ key }) => key === "vault").stage, "FullDonut");
  assert.deepEqual(eventCard("deadpoolTakeover1230").ranges, [[Number(v1230Early), Number(v1230)]]);
});

test("12.30's calendar carries Deadpool's flags while the takeover is on", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Donut1230");
    const calendar = async () => (await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/calendar/v1/timeline",
      headers: { "User-Agent": `game=Fortnite, engine=UE4, build=++Fortnite+Release-12.30-CL-${v1230}`, Authorization: `bearer ${player.token}` } })).body;
    const active = async () => (await calendar()).channels["client-events"].states[0].activeEvents.map(({ eventType }) => eventType);
    const set = (body) => post(backend.port, "/admin/api/events/schedule", undefined, { event: "deadpoolTakeover1230", ...body });
    await set({ mode: "off" });
    assert.ok(!(await active()).includes(donutBattleBus));
    await set({ mode: "custom", startAt: new Date(Date.now() - 86400000).toISOString(), endAt: new Date(Date.now() + 86400000).toISOString() });
    const flags = await active();
    assert.ok(flags.includes(donutBattleBus) && flags.includes(donutFlag), JSON.stringify(flags));
  } finally {
    await backend.close();
  }
});
