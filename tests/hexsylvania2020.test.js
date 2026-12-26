import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventCard } from "../src/admin/eventschedules.js";
import { inBuild } from "../src/builds/context.js";
import { activeEventFlags, configureEvents, fortnitemares, fortnitemaresPhase1, fortnitemaresPhase2 } from "../src/events/events.js";
import { fortnitemares2020Quests } from "../src/events/fortnitemares2020.js";
import { hexsylvaniaVentureFlag, hexsylvaniaVentureQuests, venturesFlag, venturesQuests, venturesTheaterProfile } from "../src/events/ventures.js";
import { getItem } from "../src/gamedata/items.js";
import { getQuest } from "../src/gamedata/quests.js";
import { getDifficulty } from "../src/gamedata/world.js";
import { claimQuest, completeQuest, grant } from "../src/profiles/progress.js";
import { findQuestItem } from "../src/profiles/quests.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { coreFields } from "../src/profiletransfer/format.js";
import { clientQuestLogin } from "../src/services/mcp/commands/ClientQuestLogin.js";
import { findOffer } from "../src/store/catalog.js";
import { eventStoreOffers, eventStorefront } from "../src/store/eventstore.js";
import { missionMeets, missionObjectives } from "../src/world/quests.js";
import { worldInfo } from "../src/world/theaters.js";
import { venturesId } from "../src/world/ventures.js";

// Save the World on 14.10 (CL-14312695): the Hexsylvania Venture and the Fortnitemares quest line played in it.
const v1410 = "14312695";
const v1400 = "14211474";
const v1340 = "14113327";
const v630 = "4543176";
const seasons = JSON.parse(fs.readFileSync(new URL("../gamedata/ventures.json", import.meta.url), "utf8"));
const xp = "AccountResource:phoenixxp";
const candy = "AccountResource:eventcurrency_candy";
const dusk = "Hero:hid_outlander_018_sr_t01";
const igor = "Hero:hid_ninja_018_sr_t01";
const hexTag = "Stat.Theater.Phoenix.Fortnitemares";

const inDir = (run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-hex2020-"));
  try {
    return run(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};
const withSession = (run, build = v1410) => inDir((dir) => inBuild(build, () => run(openSession(createProfileStore(dir), "hexer"))));
const itemsOf = (session, profileId = "profile0") => Object.values(session.profile(profileId).profile.items);
const amountOf = (session, templateId, profileId) => itemsOf(session, profileId)
  .filter((item) => item.templateId.toLowerCase() === templateId.toLowerCase()).reduce((sum, { quantity }) => sum + quantity, 0);
const holds = (session, questId) => Boolean(findQuestItem(session.profile("profile0").profile, questId));
const stateOf = (session, questId) => session.profile("profile0").profile.items[findQuestItem(session.profile("profile0").profile, questId)]?.attributes.quest_state;
const complete = (session, questId, choice) => {
  const { profile } = session.profile("profile0");
  const itemId = findQuestItem(profile, questId);
  assert.ok(itemId, `${questId} is held`);
  if (profile.items[itemId].attributes.quest_state === "Active") completeQuest(session, itemId);
  if (profile.items[itemId]?.attributes.quest_state === "Completed") claimQuest(session, itemId, choice);
};
const login = (session, build = v1410) => inBuild(build, () => clientQuestLogin({ session, notifications: [], profileId: "profile0" }));
const unlock = (session, build = v1410) => inBuild(build, () => {
  login(session, build);
  if (!holds(session, "outpostquest_t1_l3")) grant(session, "Quest:outpostquest_t1_l3", 1);
  complete(session, "outpostquest_t1_l3");
  login(session, build);
});
const theaterOn = (day, build = v1410) => inBuild(build, () => {
  const info = worldInfo(new Date(`${day}T12:00:00Z`));
  const index = info.theaters.findIndex(({ uniqueId }) => uniqueId === venturesId);
  return { theater: info.theaters[index], missions: info.missions[index]?.availableMissions, alerts: info.missionAlerts[index]?.availableMissionAlerts, info };
});
const nameOf = (generator) => generator.split(".").pop().replace(/^MissionGen_|_C$/g, "");

test("14.10 runs the Hexsylvania Venture and Fortnitemares, 14.00 still the Blasted Badlands", () => {
  const on = activeEventFlags(v1410);
  for (const flag of [hexsylvaniaVentureFlag, fortnitemares, fortnitemaresPhase1, fortnitemaresPhase2, "EventFlag.Starlight"]) assert.ok(on.includes(flag), flag);
  assert.ok(!on.includes(venturesFlag) && !on.includes("EventFlag.Mayday"));
  const before = activeEventFlags(v1400);
  assert.ok(before.includes(venturesFlag) && !before.includes(hexsylvaniaVentureFlag) && !before.includes(fortnitemares));
  for (const id of ["venturesHexsylvania", "fortnitemares2020"]) assert.deepEqual(eventCard(id).ranges, [[14312695, 14643651]]);
});

test("the Hexsylvania theater: the season's tag, its zones' own missions on the spooky maps, Short Range in each", () => {
  const { theater, missions, alerts, info } = theaterOn("2026-12-24");
  assert.equal(theater.theaterSlot, 2);
  assert.deepEqual(theater.runtimeInfo.theaterTags.gameplayTags, [{ tagName: hexTag }]);
  assert.match(theater.runtimeInfo.worldMapPinClass, /WM_PinHexsylvania/);
  assert.equal(info.theaters.filter(({ runtimeInfo }) => /Transylvania/.test(JSON.stringify(runtimeInfo.theaterTags))).length, 0, "the old Hexsylvania stays away");
  assert.equal(new Set(missions.map(({ missionDifficultyInfo }) => missionDifficultyInfo.rowName.slice(-2))).size, 13);
  for (const { missionModifiers, missionGenerator, tileIndex } of missions) {
    assert.deepEqual(missionModifiers.items.map(({ itemType }) => itemType), ["GameplayModifier:gm_phoenix_closequarters"]);
    const { zoneTheme } = theater.tiles[tileIndex];
    assert.match(zoneTheme, /\/ZoneThemes\/Spooky\/BP_ZT_TRV_/);
    const name = nameOf(missionGenerator);
    if (name === "TRV_Landmark") assert.match(zoneTheme, /_HF_Intro_C$/);
    if (/TrapTheStorm$/.test(name)) assert.match(zoneTheme, /_HF_CastleB?_C$/, "both trap sites");
    assert.equal(name === "SurviveTheNight", /HauntedHotel_Replay_C$/.test(zoneTheme), name);
  }
  assert.ok(alerts.length >= 26);
});

test("every zone has The Swamps, whose garden gnomes two quests need, and a forest among its solo missions every day", () => {
  for (let day = 0; day < 40; day++) {
    const { theater, missions } = theaterOn(new Date(Date.UTC(2026, 11, 1 + day)).toISOString().slice(0, 10));
    const maps = Map.groupBy(missions.filter(({ missionDifficultyInfo }) => !/_Group_/.test(missionDifficultyInfo.rowName)),
      ({ missionDifficultyInfo }) => missionDifficultyInfo.rowName);
    for (const [zone, solo] of maps) {
      const themes = solo.map(({ tileIndex }) => theater.tiles[tileIndex].zoneTheme);
      assert.ok(themes.some((theme) => /BP_ZT_TRV_SW_C$/.test(theme)), `${zone}, day ${day}: the swamps`);
      assert.ok(themes.some((theme) => /BP_ZT_TRV_HF(_CastleB?)?_C$/.test(theme)), `${zone}, day ${day}: a forest`);
    }
  }
});

test("every day has a mission for each of the season's mission quests, in the zone it names, and the quest line's first two in the lowest", () => {
  for (let day = 0; day < 40; day++) {
    const { missions } = theaterOn(new Date(Date.UTC(2026, 11, 1 + day)).toISOString().slice(0, 10));
    inBuild(v1410, () => {
      const quests = [...Array.from({ length: 12 }, (_, index) => `fall_seasonal_mission_${String(index + 1).padStart(2, "0")}`), "halloweenquest_2017_opener", "halloweenquest_2017_tts_intro"];
      for (const questId of quests) {
        for (const objective of missionObjectives(questId)) {
          assert.equal(objective.theaterTag, hexTag, questId);
          const played = missions.filter(({ missionGenerator, missionDifficultyInfo }) => missionMeets(objective, missionGenerator, missionDifficultyInfo.rowName))
            .map(({ missionDifficultyInfo }) => getDifficulty(missionDifficultyInfo.rowName).difficulty);
          assert.ok(played.length, `${questId}, day ${day}`);
          assert.ok(Math.min(...played) <= Math.max(3, objective.minimumDifficulty), `${questId}, day ${day}: ${Math.min(...played)}`);
        }
      }
      const group = missions.filter(({ missionGenerator }) => nameOf(missionGenerator) === "4Gates_Group");
      assert.ok(group.some(({ missionDifficultyInfo }) => getDifficulty(missionDifficultyInfo.rowName).difficulty === 42), `the Category 4 group storm, day ${day}`);
    });
  }
});

test("Stonewood's third Storm Shield Defense opens the season's five chains and the quest line; the last season's quests go", () => withSession((session) => {
  login(session);
  for (const questId of [...hexsylvaniaVentureQuests, ...fortnitemares2020Quests]) assert.ok(!holds(session, questId), questId);
  unlock(session, v1400);
  for (const questId of venturesQuests) assert.ok(holds(session, questId), questId);
  login(session);
  for (const questId of [...hexsylvaniaVentureQuests, ...fortnitemares2020Quests]) assert.ok(holds(session, questId), questId);
  for (const questId of venturesQuests) assert.ok(!holds(session, questId), `${questId} went with its season`);
  for (const questId of ["halloweenquest_2017_hidden_watchvideo", "halloweenquest_2017_epicheroes", "halloweenquest_2017_completemissions_1"]) assert.ok(!holds(session, questId), questId);
}));

test("the Fortnitemares quest line runs from the opener to Sanguine Dusk and its end, paying Candy", () => withSession((session) => {
  unlock(session);
  const done = new Set();
  let paid = 0;
  for (let round = 0; round < 60; round++) {
    const next = itemsOf(session).map(({ templateId, attributes }) => ({ questId: templateId.split(":")[1].toLowerCase(), state: attributes.quest_state }))
      .find(({ questId, state }) => /^(halloweenquest|reactivequest_(halloween|gathercollect_halloween|find))/.test(questId) && ["Active", "Completed"].includes(state));
    if (!next) break;
    const { rewards = [], selectableRewards } = getQuest(next.questId);
    paid += rewards.filter(({ templateId }) => /campaign_event_currency/i.test(templateId)).reduce((sum, { quantity }) => sum + quantity, 0);
    if (next.questId === "halloweenquest_killvlad") assert.equal(amountOf(session, dusk), 0, "Dusk is Vlad's");
    complete(session, next.questId, selectableRewards?.length ? 0 : undefined);
    done.add(next.questId);
    if (next.questId === "halloweenquest_killvlad") assert.equal(amountOf(session, dusk), 1);
  }
  for (const questId of ["halloweenquest_2017_tts_intro", "reactivequest_halloween_fetch_3", "reactivequest_halloween_destroy_10", "halloweenquest_killvlad", "reactivequest_halloween_fetch_5"]) assert.ok(done.has(questId), questId);
  assert.ok(paid > 0);
  assert.ok(amountOf(session, candy) >= paid, "the event currency is Candy");
  assert.equal(getItem(dusk).name, "Sanguine Dusk");
}));

test("an account that did the quest line in 2018 starts it over on 14.10, once", () => withSession((session) => {
  login(session, v630);
  inBuild(v630, () => complete(session, "halloweenquest_2017_opener"));
  unlock(session);
  assert.equal(stateOf(session, "halloweenquest_2017_opener"), "Active");
  assert.ok(!holds(session, "reactivequest_findcastles"));
  complete(session, "halloweenquest_2017_opener");
  login(session);
  assert.equal(stateOf(session, "halloweenquest_2017_opener"), "Claimed");
  assert.equal(stateOf(session, "halloweenquest_2017_tts_intro"), "Active");
}));

test("the five chains go to their twelfth, and every venture level of the season pays what 14.10 has", () => withSession((session) => {
  unlock(session);
  for (const first of hexsylvaniaVentureQuests) {
    for (let number = 1; number <= 12; number++) complete(session, first.replace(/01$/, String(number).padStart(2, "0")));
  }
  assert.ok(amountOf(session, "AccountResource:reagent_promotion_heroes") > 0, "Superchargers at the ends");
  const season = seasons.Fortnitemares;
  session.notices.length = 0;
  const before = amountOf(session, xp);
  grant(session, xp, season.levels.at(-1).totalRequiredXp - before + 10 * season.postMaxXpRequired);
  assert.equal(session.notices.at(-1).level, 60);
  for (const { level, loot } of session.notices) assert.equal(loot.items.length, (season.levels[level - 1]?.rewards ?? season.postMax[level - 51]).length, `level ${level}`);
  assert.equal(itemsOf(session).filter(({ templateId }) => templateId.toLowerCase() === "homebasenode:questreward_newfollower1_slot").length, 1);
}));

test("each season keeps its own: 13.40 to 14.10 and back, twice, gives back the XP, the power and the backpack", () => withSession((session) => {
  const wood = "WorldItem:wooditemdata";
  const starters = () => itemsOf(session, venturesTheaterProfile).filter(({ templateId }) => /_c_ore_t00$/i.test(templateId)).length;
  const held = () => ({ xp: amountOf(session, xp), power: amountOf(session, "Stat:fortitude_phoenix"), wood: amountOf(session, wood, venturesTheaterProfile), starters: starters() });
  const addWood = (id, quantity) => session.profile(venturesTheaterProfile).addItem(id, { templateId: wood, attributes: {}, quantity });
  unlock(session, v1340);
  inBuild(v1340, () => grant(session, xp, seasons.RoadTrip.levels[9].totalRequiredXp));
  addWood("a", 50);
  const badlands = held();
  assert.ok(badlands.power > 0);
  assert.equal(badlands.starters, 4);

  login(session);
  assert.deepEqual(held(), { xp: 0, power: 0, wood: 0, starters: 4 }, "level 1, with the starter weapons");
  grant(session, xp, seasons.Fortnitemares.levels[4].totalRequiredXp);
  addWood("b", 7);
  const hexsylvania = held();
  for (let visit = 0; visit < 2; visit++) {
    login(session, v1340);
    assert.deepEqual(held(), badlands, `13.40, visit ${visit}`);
    login(session, v1400);
    assert.deepEqual(held(), badlands, "14.00 plays the same season");
    login(session);
    assert.deepEqual(held(), hexsylvania, `14.10, visit ${visit}`);
  }
  // A build without a season in between, and the kept seasons never go to a client.
  login(session, "13777676");
  login(session);
  assert.deepEqual(held(), hexsylvania);
  assert.equal(coreFields.coreVentureSeasons, "object");
  assert.ok(!Object.keys(session.response("profile0", -1).profileChanges[0].profile).some((key) => /^core/.test(key)));
  assert.ok(!Object.keys(session.response(venturesTheaterProfile, -1).profileChanges[0].profile).some((key) => /^core/.test(key)));
}, v1340));

test("an account from before the seasons were kept, and one whose backpack wasn't saved with it, lose nothing", () => {
  const wood = "WorldItem:wooditemdata";
  const setUp = (session) => {
    unlock(session, v1340);
    inBuild(v1340, () => grant(session, xp, 20000));
    session.profile(venturesTheaterProfile).addItem("a", { templateId: wood, attributes: {}, quantity: 50 });
  };
  withSession((session) => {
    setUp(session);
    delete session.profile(venturesTheaterProfile).profile.coreVentureSeason;
    login(session);
    assert.equal(amountOf(session, xp), 0);
    assert.equal(amountOf(session, wood, venturesTheaterProfile), 0);
    login(session, v1340);
    assert.equal(amountOf(session, xp), 20000);
    assert.equal(amountOf(session, wood, venturesTheaterProfile), 50);
  }, v1340);
  // The account's profile was saved, the backpack's not: it still says whose it is, and follows at the next login.
  inDir((dir) => inBuild(v1340, () => {
    const profiles = createProfileStore(dir);
    const first = openSession(profiles, "hexer");
    setUp(first);
    first.commit();
    const half = openSession({ ...profiles, saveAll: undefined, settings: {}, load: profiles.load, exists: profiles.exists,
      save: (profile) => { if (profile.profileId === venturesTheaterProfile) throw new Error("disk full"); return profiles.save(profile); } }, "hexer");
    login(half);
    assert.throws(() => inBuild(v1410, () => half.commit()), /disk full/);
    const after = openSession(createProfileStore(dir), "hexer");
    assert.equal(after.profile("profile0").profile.coreVentureSeason, "Fortnitemares");
    assert.equal(amountOf(after, wood, venturesTheaterProfile), 50, "still there");
    login(after);
    assert.equal(amountOf(after, wood, venturesTheaterProfile), 0);
    login(after, v1340);
    assert.equal(amountOf(after, wood, venturesTheaterProfile), 50);
    assert.equal(amountOf(after, xp), 20000);
  }));
});

test("the shops on 14.10: Plague Doctor Igor, no summer items, and for Candy the year's own Fortnitemares Llama alone", () => {
  configureEvents({ mode: "auto", seasonStarts: { 14: "2020-08-27" } });
  try {
    const offered = (build, iso) => inBuild(build, () => eventStoreOffers(new Date(iso))[eventStorefront].map(({ templateId }) => templateId));
    const first = offered(v1410, "2020-08-27T12:00:00Z");
    assert.equal(inBuild(v1410, () => getItem(igor).name), "Plague Doctor Igor");
    assert.ok(first.includes(igor));
    assert.ok(first.includes("Hero:hid_outlander_myth02_sr_t01"), "Ragnarok");
    assert.ok(!first.includes("Hero:hid_commando_011_f_v1_roadtrip_sr_t01"), "gone on 4 September");
    assert.ok(!offered(v1400, "2020-09-10T12:00:00Z").includes(igor) && offered(v1400, "2020-09-12T12:00:00Z").includes(igor), "14.00 on his day");
    inBuild(v1410, () => {
      assert.ok(findOffer("core_event_fortnitemares2020_llama"));
      for (const id of ["core_event_fortnitemares_llama", "core_event_fortnitemares2018_llama", "core_event_fortnitemares2019_llama"]) assert.ok(!findOffer(id), id);
    });
    assert.ok(inBuild(v630, () => findOffer("core_event_fortnitemares2018_llama")), "2018's as before");
  } finally {
    configureEvents(null);
  }
});
