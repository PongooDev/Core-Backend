import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventCard } from "../src/admin/eventschedules.js";
import { inBuild } from "../src/builds/context.js";
import { rollContents } from "../src/cardpacks/contents.js";
import { eventCurrencyOf } from "../src/events/eventtickets.js";
import { activeEventFlags, configureEvents, dungeonsAutumn2020, dungeonsFlag, season11Frostnite, season11WinterFest1, winterfestVentureFlag } from "../src/events/events.js";
import { frostnite2019WeekNow } from "../src/events/frostnite2019.js";
import { hexsylvaniaVentureFlag, winterfestVentureQuests } from "../src/events/ventures.js";
import { getItem } from "../src/gamedata/items.js";
import { getQuest } from "../src/gamedata/quests.js";
import { claimQuest, completeQuest, grant } from "../src/profiles/progress.js";
import { findQuestItem } from "../src/profiles/quests.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { clientQuestLogin } from "../src/services/mcp/commands/ClientQuestLogin.js";
import { findOffer } from "../src/store/catalog.js";
import { findRealMoneyOffer, foundersOffers, grantRealMoneyOffer } from "../src/store/currency.js";
import { season14EventItems } from "../src/store/eventstore.js";
import { crackshotId } from "../src/world/crackshot.js";
import { isFrostnite } from "../src/world/frostnite.js";
import { missionMeets, missionObjectives } from "../src/world/quests.js";
import { worldInfo } from "../src/world/theaters.js";
import { venturesId } from "../src/world/ventures.js";

// Save the World on 14.60 (CL-14786821): the winter of Epic's Homebase Status Report of 18 November 2020.
const v1460 = "14786821";
const v1450 = "14643651";
const snowflakes = "AccountResource:eventcurrency_snowballs";
const withSession = (run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-stw1460-"));
  try {
    return inBuild(v1460, () => run(openSession(createProfileStore(dir), "flannel")));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
};
const profileOf = (session, id = "profile0") => session.profile(id).profile;
const amountOf = (session, templateId) => Object.values(profileOf(session).items).filter((item) => item.templateId.toLowerCase() === templateId.toLowerCase())
  .reduce((sum, { quantity }) => sum + quantity, 0);
const holds = (session, questId) => Boolean(findQuestItem(profileOf(session), questId));
const complete = (session, questId) => {
  const profile = profileOf(session);
  const itemId = findQuestItem(profile, questId);
  assert.ok(itemId, `${questId} is held`);
  if (profile.items[itemId].attributes.quest_state === "Active") completeQuest(session, itemId);
  if (profile.items[itemId]?.attributes.quest_state === "Completed") claimQuest(session, itemId);
};
const login = (session) => clientQuestLogin({ session, notifications: [], profileId: "profile0" });
const theaterOn = (day, matches) => inBuild(v1460, () => {
  const info = worldInfo(new Date(`${day}T12:00:00Z`));
  const index = info.theaters.findIndex(({ uniqueId }) => matches(uniqueId));
  return { theater: info.theaters[index], missions: info.missions[index]?.availableMissions, info };
});
const nameOf = (generator) => generator.split(".").pop().replace(/^MissionGen_|_C$/g, "");

test("14.60 runs the winter in Fortnitemares' place, 14.50 none of it", () => {
  const winter = [winterfestVentureFlag, season11WinterFest1, season11Frostnite];
  const over = [hexsylvaniaVentureFlag, "EventFlag.Fortnitemares", "EventFlag.FortnitemaresPhase1", "EventFlag.Season11.Fortnitemares.Quests.Phase1"];
  const [now, before] = [activeEventFlags(v1460), activeEventFlags(v1450)];
  for (const flag of winter) assert.ok(now.includes(flag) && !before.includes(flag), flag);
  for (const flag of over) assert.ok(!now.includes(flag) && before.includes(flag), flag);
  for (const flag of ["EventFlag.Starlight", "EventFlag.YarrrTwo"]) assert.ok(now.includes(flag), flag);
  for (const id of ["hollyJollyRansom2020", "frostnite2020"]) assert.deepEqual(eventCard(id).ranges, [[14786821, 15526472]], id);
  assert.deepEqual(eventCard("venturesWinterfest").ranges, [[14786821, 15083856]], "Mild Meadows after it");
});

test("Flannel Falls: the season's tag, the lakeside, a Super Heroic modifier for each class, thirteen zones", () => {
  const { theater, missions, info } = theaterOn("2026-12-26", (id) => id === venturesId);
  assert.deepEqual([theater.theaterSlot, theater.displayName.en, theater.runtimeInfo.theaterTags.gameplayTags], [2, "Flannel Falls", [{ tagName: "Stat.Theater.Phoenix.Winterfest" }]]);
  assert.equal(new Set(missions.map(({ missionDifficultyInfo }) => missionDifficultyInfo.rowName.slice(-2))).size, 13);
  // The holiday husks its quests ask for.
  assert.deepEqual(theater.runtimeInfo.eventDependentTheaterTags.map(({ requiredEventFlag, relatedTag }) => [requiredEventFlag, relatedTag.tagName.split(".").pop()]),
    ["BaseHusk", "Sploder", "Elf", "Lobber", "Krampus"].map((husk) => [winterfestVentureFlag, husk]));
  for (const { missionModifiers, tileIndex } of missions) {
    assert.deepEqual(missionModifiers.items.map(({ itemType }) => itemType.replace("GameplayModifier:gm_phoenix_super", "")), ["heroic", "constructor", "ninja", "outlander"]);
    assert.match(theater.tiles[tileIndex].zoneTheme, /BP_ZT_AD_Lakeside_C$/);
  }
  const sockets = info.theaters.map(({ runtimeInfo }) => runtimeInfo.socket);
  assert.equal(new Set(sockets).size, sockets.length, sockets.join());
});

test("every day has a mission for each of the season's mission quests, in the zone it names", () => {
  for (let day = 0; day < 40; day++) {
    const { missions } = theaterOn(new Date(Date.UTC(2026, 11, 1 + day)).toISOString().slice(0, 10), (id) => id === venturesId);
    inBuild(v1460, () => {
      for (let n = 1; n <= 12; n++) {
        const questId = `winter_seasonal_mission_${String(n).padStart(2, "0")}`;
        if (n === 1 || n === 6) continue; // Any mission, any mission alert.
        const objectives = missionObjectives(questId);
        assert.ok(objectives.length, questId);
        for (const objective of objectives) {
          assert.ok(missions.some(({ missionGenerator, missionDifficultyInfo }) => missionMeets(objective, missionGenerator, missionDifficultyInfo.rowName)), `${questId}, day ${day}: ${missions.map(({ missionGenerator }) => nameOf(missionGenerator))}`);
        }
      }
    });
  }
});

test("the season's quests start with Ventures' unlock, the winter's with the login; they pay Snowflake Tickets", () => withSession((session) => {
  login(session);
  assert.ok(holds(session, "s11_landmark_quest_f1") && holds(session, "s11_holdfastquest_season_burner") && holds(session, "s11_holdfastquest_frosty_30"));
  assert.ok(!holds(session, "s11_holdfastquest_merry_30"), "Frosty Turf alone");
  assert.ok(!holds(session, "winter_seasonal_mission_01"));
  if (!holds(session, "outpostquest_t1_l3")) grant(session, "Quest:outpostquest_t1_l3", 1);
  complete(session, "outpostquest_t1_l3");
  login(session);
  for (const questId of winterfestVentureQuests) assert.ok(getQuest(questId) && holds(session, questId), questId);
  const before = amountOf(session, snowflakes);
  complete(session, "s11_landmark_quest_f1");
  assert.equal(amountOf(session, snowflakes) - before, 250);
  assert.ok(holds(session, "s11_reactivekill_quest_f2"));
  // A venture level comes with 14.60's own table.
  grant(session, "AccountResource:phoenixxp_reward", 60000);
  assert.ok(amountOf(session, "Stat:fortitude_phoenix") > 0);
}));

test("the tickets are Snowflake Tickets on 14.60 and buy the Holiday Llama: a toy weapon or a holiday hero", () => {
  const ticket = "AccountResource:campaign_event_currency";
  assert.deepEqual([inBuild(v1460, () => eventCurrencyOf(ticket)), inBuild(v1450, () => eventCurrencyOf(ticket))], [snowflakes, "AccountResource:eventcurrency_candy"]);
  inBuild(v1460, () => {
    const llama = findOffer("core_event_winter2020_llama");
    assert.deepEqual([llama.templateId, llama.currencySubType, llama.price], ["CardPack:cardpack_event_persistent_holiday", snowflakes, 500]);
    for (const id of ["core_event_winter2019_llama", "core_event_fortnitemares2020_llama", "core_event_lunar1140_llama"]) assert.ok(!findOffer(id), id);
    for (let n = 0; n < 20; n++) {
      const items = rollContents(llama.templateId);
      assert.ok(items.some(({ templateId }) => /^(Schematic|Hero):/i.test(templateId) && /_(vr|sr)_/i.test(templateId)), JSON.stringify(items));
      for (const { templateId } of items) assert.ok(getItem(templateId), templateId);
    }
  });
  inBuild(v1450, () => assert.ok(findOffer("core_event_fortnitemares2020_llama") && !findOffer("core_event_winter2020_llama")));
});

test("Crackshot's Neighborhood and Frostnite, with Frosty Turf, are on the map", () => {
  assert.ok(theaterOn("2026-12-26", (id) => id === crackshotId).missions.length >= 18);
  const { missions } = theaterOn("2026-12-26", isFrostnite);
  assert.ok(missions.some(({ missionGenerator }) => /Challenge_FrostyTurf/.test(missionGenerator)));
  assert.equal(inBuild(v1460, () => frostnite2019WeekNow().name), "Frosty Turf");
});

test("a host's own flags without the two winter events bring the Dungeons' Candy and the Fortnitemares Llama back", () => {
  configureEvents({ mode: "custom", customFlags: [dungeonsAutumn2020, dungeonsFlag] });
  try {
    inBuild(v1460, () => {
      assert.equal(eventCurrencyOf("AccountResource:campaign_event_currency"), "AccountResource:eventcurrency_candy");
      assert.ok(findOffer("core_event_fortnitemares2020_llama") && !findOffer("core_event_winter2020_llama"));
    });
  } finally {
    configureEvents(null);
  }
});

test("the Event Store's two heroes and the Powerhouse Pack are 14.60's", () => {
  const added = season14EventItems.filter(({ fromBuild }) => fromBuild === Number(v1460));
  inBuild(v1460, () => assert.deepEqual(added.map(({ templateId, price, from }) => [getItem(templateId)?.name, price, from.slice(0, 10)]),
    [["Subzero Zenith", 3200, "2020-11-21"], ["Lynx Kassandra", 3200, "2020-11-28"]]));
  const pack = "core_stw_powerhouse";
  const sold = (build) => inBuild(build, () => foundersOffers("buyer", { items: {} }).map(({ offerId }) => offerId).filter((id) => id.startsWith("core_stw_")));
  assert.deepEqual([sold(v1460), sold(v1450)], [[pack], ["core_stw_samuraiscrapper"]]);
  withSession((session) => {
    grantRealMoneyOffer(session, findRealMoneyOffer(pack));
    const has = (id, profile = "profile0") => Object.values(profileOf(session, profile).items).some(({ templateId }) => templateId.toLowerCase() === id);
    assert.ok(has("quest:stwstarterbundle03_getrewards") && has("token:campaignaccess"));
    assert.ok(has("athenacharacter:cid_932_athena_commando_m_shockwave", "athena") && has("athenabackpack:bid_649_shockwave", "athena"));
  });
});
