import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventCard, eventSchedules } from "../src/admin/eventschedules.js";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, versionOf } from "../src/builds/detect.js";
import { rollContents } from "../src/cardpacks/contents.js";
import { apolloIntroRuntimeOptions } from "../src/events/apollointro.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { datedEvent, sanitizeDatedFlags, sourdropperCalendarEvent } from "../src/events/datedflags.js";
import { activeEventFlags, configureEvents, dungeonsFlag, lobbySeason11 } from "../src/events/events.js";
import { eventDaysOf } from "../src/events/fourteendays.js";
import { season11Frostnite } from "../src/events/frostnite2019.js";
import { season11WinterFest1 } from "../src/events/hollyjollyransom.js";
import { loveAndWarFlagsNow, loveAndWarStates, ltmSourdropper } from "../src/events/loveandwar.js";
import { goldLodge1150States } from "../src/events/goldlodge1150.js";
import { creativeIslandLtms1150, ltmOn, ltms } from "../src/events/ltms.js";
import { season11WinterFest3 } from "../src/events/misfittoys.js";
import { season4Flag } from "../src/events/season4flags.js";
import { athenaChallengeBundles, athenaChallengeSchedules, athenaCosmetics, athenaSeason } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { athenaQuestLogin } from "../src/profiles/athena.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { findOffer } from "../src/store/catalog.js";
import { eventStoreOffers } from "../src/store/eventstore.js";
import { configureItemShop } from "../src/store/itemshop.js";

// Fortnite 11.50 (CL-11265652, Update v11.50, 5 February 2020), Chapter 2 Season 1's tenth and last build, on its own data
// (gamedata/11265652).
const v1150 = "11265652";
const v1140 = "11039906";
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

// Season 11's replay set so that the real clock stands at a day of Epic's season.
const onReplay = (iso, run) => {
  const dayMs = 24 * 60 * 60 * 1000;
  const days = Math.floor((Date.parse(iso) - Date.parse("2019-10-15T00:00:00.000Z")) / dayMs);
  const start = Math.floor(Date.now() / dayMs) * dayMs - days * dayMs;
  configureItemShop({ mode: "fnbr", seasonStarts: { 11: new Date(start).toISOString() } });
  configureEvents({ mode: "auto" });
  try {
    return run();
  } finally {
    configureEvents(null);
    configureItemShop(null);
  }
};
const withStore = (run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-1150-"));
  try {
    return run((build, work) => inBuild(build, () => {
      const session = openSession(createProfileStore(dir), "a1150000000000000000000000000001");
      const result = work(session);
      session.commit();
      return result;
    }));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};

test("11.50 is CL-11265652 on its own data, Chapter 2 Season 1's Battle Pass as 11.40's, with Love and War's cosmetics", () => {
  assert.equal(versionOf(v1150), "11.50");
  assert.deepEqual(allowedBuildList(["11.50"]), [v1150]);
  assert.equal(dataBuild(v1150), v1150);
  assert.equal(dataBuild(v1140), v1140, "11.40 keeps its own data");
  assert.equal(releasedOn(v1150), Date.UTC(2020, 1, 5));
  const pass = (build) => inBuild(build, () => [athenaSeason().bookFreeRewards, athenaSeason().bookPaidRewards, athenaSeason().punchCard]);
  assert.deepEqual(pass(v1150), pass(v1140));
  const added = Object.keys(inBuild(v1150, athenaCosmetics)).filter((id) => !inBuild(v1140, athenaCosmetics)[id]);
  assert.equal(added.length, 21);
  for (const id of ["AthenaCharacter:cid_696_athena_commando_f_darkheart", "AthenaLoadingScreen:lsid_224_loveandwar_love", "AthenaLoadingScreen:lsid_225_loveandwar_war"]) {
    assert.ok(added.includes(id), id);
  }
  const schedule = inBuild(v1150, athenaChallengeSchedules).bundleschedule_event_sourdropper;
  assert.equal(schedule.eventName, ltmSourdropper);
  const bundle = (build) => inBuild(build, athenaChallengeBundles).questbundle_event_sourdropper.quests.map(({ quest }) => quest);
  assert.equal(bundle(v1150).length, 15);
  assert.ok(bundle(v1150).includes("quest_sourdropper_complete_love_quests"));
  assert.ok(!bundle(v1140).includes("quest_sourdropper_complete_love_quests"), "11.40's schedule is the earlier one");
});

test("11.50 keeps the lobby, the intro, Dungeons, Save the World's holidays and Misfit Toys, the LTMs and 11.40's playlists", () => {
  withConfig({ mode: "auto" }, () => {
    const flags = activeEventFlags(v1150);
    for (const flag of [lobbySeason11, dungeonsFlag]) assert.ok(flags.includes(flag), flag);
  });
  onReplay("2020-02-06T12:00:00Z", () => inBuild(v1150, () => {
    const flags = activeEventFlags(v1150);
    for (const flag of [season11WinterFest1, season11WinterFest3, season11Frostnite]) assert.ok(flags.includes(flag), flag);
  }));
  assert.deepEqual(apolloIntroRuntimeOptions(v1150, {}), ["bEnableApolloIntro=true"]);
  for (const id of ["teamRumbleSeason11", "creative", "tutorial", "arenaSolo", "arenaSquads", "battleLab", "creativeGunFright"]) {
    const [first, last] = ltms.find((ltm) => ltm.id === id).builds;
    assert.ok(first <= Number(v1150) && Number(v1150) <= last, id);
  }
  assert.deepEqual(buildPlaylists[v1150], buildPlaylists[v1140]);
  for (const id of ["hollyJollyRansom", "seasonsHauntings", "frostnite2019", "season11Lobby", "dungeons2019", "misfitToys", "loveAndWar1150"]) {
    assert.ok(eventSchedules({}).find((card) => card.id === id).ranges.some(([from, to]) => from <= Number(v1150) && Number(v1150) <= to), id);
  }
  assert.deepEqual(eventCard("misfitToys").ranges, [[11039906, 11265652]]);
  assert.deepEqual(eventCard("loveAndWar1150").ranges, [[11265652, 11265652]]);
});

test("Love and War on 11.50: the Search and Destroy challenges' flags from 5 to 17 February 2020, their days counted from its start", () => {
  const on = (iso, config = season11(), build = v1150) => withConfig(config, () => (loveAndWarStates(at(iso), build)[0]?.events ?? []).map(({ eventType }) => eventType).sort());
  const all = [ltmSourdropper, sourdropperCalendarEvent].sort();
  assert.deepEqual(on("2020-02-05T13:00:00Z"), []);
  assert.deepEqual(on("2020-02-05T14:00:00Z"), all);
  assert.deepEqual(on("2020-02-17T13:00:00Z"), all);
  assert.deepEqual(on("2020-02-17T14:00:00Z"), []);
  assert.deepEqual(on("2020-02-06T00:00:00Z", season11(), v1140), [], "11.40's paks have the schedule but not Love and War");
  assert.deepEqual(on("2020-02-06T00:00:00Z", season11({ loveAndWar1150: { mode: "off" } })), []);
  assert.deepEqual(withConfig(season11(), () => loveAndWarFlagsNow(at("2020-02-06T00:00:00Z"), v1150)).sort(), all);
  const day = (iso) => withConfig(season11(), () => inBuild(v1150, () => eventDaysOf(ltmSourdropper, at(iso))));
  assert.deepEqual([day("2020-02-05T12:00:00Z"), day("2020-02-05T15:00:00Z"), day("2020-02-06T15:00:00Z"), day("2020-02-09T15:00:00Z")], [null, 0, 1, 4]);
  assert.equal(datedEvent("loveAndWar1150").challenges, "BundleSchedule_Event_Sourdropper");
  assert.ok(season4Flag(ltmSourdropper));
});

test("Love and War's challenges at quest login on 11.50: seven at the start, two more a day; none on 11.40", () => {
  const given = (session) => Object.values(session.profile("athena").profile.items).map(({ templateId }) => templateId.toLowerCase());
  onReplay("2020-02-12T12:00:00Z", () => withStore((on) => {
    on(v1150, (session) => {
      athenaQuestLogin(session);
      const items = given(session);
      assert.ok(items.includes("challengebundleschedule:bundleschedule_event_sourdropper"));
      assert.ok(items.includes("challengebundle:questbundle_event_sourdropper"));
      for (const quest of ["quest_sourdropper_play", "quest_sourdropper_heal_teammate_bandage_bazooka", "quest_sourdropper_apply_health_or_shields"]) {
        assert.ok(items.includes(`quest:${quest}`), quest);
      }
    });
  }));
  onReplay("2020-02-12T12:00:00Z", () => withStore((on) => on(v1140, (session) => {
    athenaQuestLogin(session);
    assert.ok(!given(session).includes("challengebundle:questbundle_event_sourdropper"));
  })));
  onReplay("2020-01-20T12:00:00Z", () => withStore((on) => on(v1150, (session) => {
    athenaQuestLogin(session);
    assert.ok(!given(session).includes("challengebundle:questbundle_event_sourdropper"), "before Love and War");
  })));
});

test("Search and Destroy: Creative's two Sourdropper islands on 11.50 once their codes are set, by Original dates in Love and War", () => {
  assert.deepEqual(creativeIslandLtms1150.map(({ playlistName, playlistTeams, builds }) => [playlistName, playlistTeams, builds]), [
    ["Playlist_Creative_SourDropper_1_BF", { maxTeamCount: 2, maxTeamSize: 6, maxSquadSize: 6 }, [11265652, 11265652]],
    ["Playlist_Creative_SourDropper_2_BF", { maxTeamCount: 2, maxTeamSize: 6, maxSquadSize: 6 }, [11265652, 11265652]]]);
  const [first] = creativeIslandLtms1150;
  const codes = { creativeLtmIslands: { Playlist_Creative_SourDropper_1_BF: ["1234-5678-9012"] } };
  const state = (settings, iso, build = v1150) => withConfig(season11(), () => inBuild(build, () => ltmOn(first.id, build, settings, at(iso))));
  assert.equal(state({ matchmakingModes: { [first.id]: true } }, "2020-02-06T12:00:00Z"), false, "no island without a code");
  assert.equal(state({ ...codes, matchmakingModes: { [first.id]: true } }, "2020-02-06T12:00:00Z"), true);
  assert.equal(state({ ...codes, ltmOriginalDates: true }, "2020-02-06T12:00:00Z"), true);
  assert.equal(state({ ...codes, ltmOriginalDates: true }, "2020-02-19T12:00:00Z"), false);
  assert.equal(state({ ...codes, matchmakingModes: { [first.id]: true } }, "2020-02-06T12:00:00Z", v1140), true, "by its switch on 11.40 too: no build range gates a playlist");
  assert.equal(state({ ...codes, ltmOriginalDates: true }, "2020-02-06T12:00:00Z", v1140), false, "never by Original dates off its own builds");
});

test("Save the World's Event Store on 11.50: Love Ranger Jonesy and the Heartbreaker Crossbow from 8 February", () => {
  const offered = (build, iso) => withConfig(season11(), () => inBuild(build, () => Object.values(eventStoreOffers(at(iso))).flat()
    .map(({ templateId, itemGrants }) => templateId ?? itemGrants[0].templateId)));
  const valentine = ["Hero:hid_commando_guntough_valentine_sr_t01", "Schematic:sid_sniper_crossbow_sr_ore_t01"];
  for (const id of valentine) {
    assert.ok(offered(v1150, "2020-02-09T12:00:00Z").includes(id), id);
    assert.ok(!offered(v1150, "2020-02-07T12:00:00Z").includes(id), `${id} before 8 February`);
    assert.ok(!offered(v1140, "2020-02-09T12:00:00Z").includes(id), `${id} isn't 11.40's`);
  }
  assert.ok(offered(v1150, "2020-02-09T12:00:00Z").includes("Hero:hid_ninja_018_sr_t01"), "the season's heroes stay");
});

test("Season 11's stores by Epic's Homebase Status Reports: a weapon a week from 11.20 to 11.40, the winter's heroes and 11.40's Lunar Llama", () => {
  const offered = (build, iso) => withConfig(season11(), () => inBuild(build, () => Object.values(eventStoreOffers(at(iso))).flat()
    .map(({ templateId, itemGrants }) => (templateId ?? itemGrants[0].templateId).toLowerCase())));
  const weapons = ["pistol_singleburst_blackmetal", "explosive_blackmetal", "edged_sword_halloween", "launcher_grenade_winter", "assault_winter",
    "explosive_rocket_winter", "pistol_silenced_christmas", "sniper_hydraulic_bow", "sniper_blackmetal_bow"];
  const weekly = (build, day) => weapons.filter((name) => offered(build, `${day}T12:00:00Z`).includes(`schematic:sid_${name}_sr_ore_t01`));
  for (const [build, day, expected] of [["10297577", "2019-11-21", "pistol_singleburst_blackmetal"], ["10297577", "2019-11-28", "explosive_blackmetal"],
    ["10481509", "2019-12-05", "edged_sword_halloween"], ["10481509", "2019-12-12", undefined], ["10708866", "2019-12-11", "edged_sword_halloween"],
    ["10708866", "2019-12-12", "launcher_grenade_winter"], ["10708866", "2019-12-19", undefined], ["10800459", "2019-12-19", "assault_winter"],
    ["10800459", "2019-12-26", "explosive_rocket_winter"], ["10800459", "2020-01-02", "pistol_silenced_christmas"],
    ["10800459", "2020-01-09", "sniper_hydraulic_bow"], ["10800459", "2020-01-16", undefined], ["10800459", "2020-01-23", undefined],
    [v1140, "2020-01-15", "sniper_hydraulic_bow"], [v1140, "2020-01-23", "sniper_blackmetal_bow"], [v1150, "2020-02-06", undefined]]) {
    assert.deepEqual(weekly(build, day), expected ? [expected] : [], `${build} on ${day}`);
  }
  const from = (build, id, before, day) => {
    assert.ok(!offered(build, `${before}T12:00:00Z`).includes(id), `${id} on ${before}`);
    assert.ok(offered(build, `${day}T12:00:00Z`).includes(id), `${id} on ${day}`);
  };
  from("10708866", "hero:hid_outlander_007_rs01_sr_t01", "2019-12-11", "2019-12-12");
  from("10800459", "hero:hid_outlander_022_sr_t01", "2020-01-08", "2020-01-09");
  from(v1140, "hero:hid_outlander_023_sr_t01", "2020-01-15", "2020-01-16");
  from(v1140, "hero:hid_commando_014_wukong_sr_t01", "2020-01-24", "2020-01-25");
  from(v1140, "schematic:sid_blunt_hammer_heavy_dragon_sr_ore_t01", "2020-01-24", "2020-01-25");
  from(v1140, "hero:hid_ninja_009_f_valentine_sr_t01", "2020-01-31", "2020-02-01");
  from(v1150, "hero:hid_ninja_024_sr_t01", "2020-02-14", "2020-02-15");
  assert.ok(!offered("10800459", "2020-02-02T12:00:00Z").includes("hero:hid_commando_014_wukong_sr_t01"), "11.31 hasn't 11.40's");
});

test("11.40's Lunar Llama is on sale from 25 January 2020 for Snowflake Tickets; 11.31's Winter Llama has Tank and Monks from their days", () => {
  const lunar = (build, iso) => onReplay(iso, () => inBuild(build, () => findOffer("core_event_lunar1140_llama")));
  assert.equal(lunar(v1140, "2020-01-24T12:00:00Z"), undefined);
  assert.equal(lunar("10800459", "2020-01-26T12:00:00Z"), undefined);
  for (const build of [v1140, v1150]) {
    const offer = lunar(build, "2020-01-26T12:00:00Z");
    assert.deepEqual([offer.price, offer.currencySubType], [500, "AccountResource:eventcurrency_snowballs"]);
  }
  const heroes = (iso) => onReplay(iso, () => inBuild("10800459", () => {
    const rolled = Array.from({ length: 1500 }, () => rollContents("CardPack:cardpack_event_2019_winter").at(-1).templateId);
    return ["constructor_032_toyconstructor", "ninja_034_toymonkey"].filter((name) => rolled.some((templateId) => templateId.includes(name)));
  }));
  assert.deepEqual(heroes("2019-12-20T12:00:00Z"), []);
  assert.deepEqual(heroes("2019-12-27T12:00:00Z"), ["constructor_032_toyconstructor"]);
  assert.deepEqual(heroes("2020-01-03T12:00:00Z"), ["constructor_032_toyconstructor", "ninja_034_toymonkey"]);
});

test("11.50's lead-up to Season 2: the Lodge's gold phases GP2 to GP5, one at a time from 16 February 2020 (Core-Backend #498)", () => {
  const on = (iso, config = season11(), build = v1150) => withConfig(config, () => (goldLodge1150States(at(iso), build)[0]?.events ?? []).map(({ eventType }) => eventType));
  assert.deepEqual(on("2020-02-16T13:00:00Z"), []);
  assert.deepEqual(on("2020-02-16T14:00:00Z"), ["GP2"]);
  assert.deepEqual(on("2020-02-17T14:00:00Z"), ["GP3"]);
  assert.deepEqual(on("2020-02-18T20:00:00Z"), ["GP4"]);
  assert.deepEqual(on("2020-02-19T14:00:00Z"), ["GP5"]);
  assert.deepEqual(on("2020-02-19T23:00:00Z"), ["GP5"]);
  assert.deepEqual(on("2020-02-17T14:00:00Z", season11(), v1140), [], "11.40's map has no gold phases");
  assert.deepEqual(on("2020-02-17T14:00:00Z", season11({ goldLodge1150: { mode: "off" } })), []);
  // The map's: on with the seasonal events in another mode too.
  assert.deepEqual(on("2020-02-17T14:00:00Z", { ...season11(), mode: "off" }), ["GP3"]);
  const card = eventCard("goldLodge1150");
  assert.deepEqual([card.ranges, card.always], [[[11265652, 11265652]], true]);
});
