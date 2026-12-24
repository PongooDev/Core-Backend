import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eventCard } from "../src/admin/eventschedules.js";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, seasonName, versionOf } from "../src/builds/detect.js";
import { apolloIntroBuilds } from "../src/events/apollointro.js";
import { blockbusterEventQuests, blockbusterQuests } from "../src/events/blockbuster2018.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { activeEventFlags, blockbuster2018, blockbuster2018Callout, blockbuster2018Phase1, blockbuster2018Phase4, blockbuster2020, configureEvents,
  deadpoolYachtCalendarEvent, dungeons2020, isEventActive, lobbySeason11, lobbySeason12, lobbyStwBlockbuster, lobbyStwSeason12,
  lteTechRelease1230HF } from "../src/events/events.js";
import { eventQuestLine, startEventRuns } from "../src/events/quests.js";
import { ltms } from "../src/events/ltms.js";
import { athenaPlayerPerks, athenaSeason } from "../src/gamedata/athena.js";
import { dataBuild } from "../src/gamedata/read.js";
import { getQuest } from "../src/gamedata/quests.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { findOffer } from "../src/store/catalog.js";
import { eventStoreInstanceNow } from "../src/store/eventstore.js";
import { configureItemShop } from "../src/store/itemshop.js";

// Fortnite 12.40 (CL-12837456, Update v12.40, 15 April 2020), Chapter 2 Season 2's last build, on its own data
// (gamedata/12837456).
const v1240 = "12837456";
const v1230 = "12624643";
const v40 = "4039451";
const v45 = "4166199";
const withConfig = (config, run) => {
  configureEvents(config);
  try {
    return run();
  } finally {
    configureEvents(null);
  }
};
const inRange = ([first, last], build) => Number(first) <= Number(build) && Number(build) <= Number(last);

test("12.40 is CL-12837456 on its own data, the last of Chapter 2 Season 2, selling 12.30's Battle Pass offers", () => {
  assert.equal(versionOf(v1240), "12.40");
  assert.deepEqual(allowedBuildList(["12.40"]), [v1240]);
  assert.equal(dataBuild(v1240), v1240);
  assert.equal(dataBuild(v1230), v1230, "12.30 keeps its own data");
  assert.equal(releasedOn(v1240), Date.UTC(2020, 3, 15));
  assert.equal(seasonName(12), "Chapter 2 Season 2 (12.00 – 12.61)");
  const season = inBuild(v1240, athenaSeason);
  assert.equal(season.seasonNumber, 12);
  assert.deepEqual([season.battlePassOfferId, season.battlePassLevelOfferId],
    inBuild(v1230, () => [athenaSeason().battlePassOfferId, athenaSeason().battlePassLevelOfferId]));
});

test("12.40's Spy Games factions reach 40 with no flag; 12.30's hotfix flag is gone", () => {
  const caps = (build) => inBuild(build, () => athenaPlayerPerks()["PlayerTech:ptid_spyteam_01"].levelCaps
    .map(({ levelCap, eventFlag }) => [levelCap, eventFlag || null]));
  assert.deepEqual(caps(v1240), [[40, null]]);
  assert.deepEqual(inBuild(v1240, () => athenaPlayerPerks()["PlayerTech:ptid_spyteam_02"].levelCaps.map(({ levelCap }) => levelCap)), [40]);
  withConfig({ mode: "auto" }, () => assert.ok(!activeEventFlags(v1240).includes(lteTechRelease1230HF)));
  assert.deepEqual(eventCard("spyGames1221").ranges, [[12353830, 13498980]]);
});

test("12.40's lobby flags: the season lobbies and DPY01 carry on; Save the World's Blockbuster returns", () => {
  withConfig({ mode: "auto" }, () => {
    const flags = activeEventFlags(v1240);
    for (const flag of [lobbySeason11, lobbySeason12, lobbyStwSeason12, deadpoolYachtCalendarEvent, blockbuster2018Phase1, blockbuster2018Phase4,
      blockbuster2018Callout, lobbyStwBlockbuster]) assert.ok(flags.includes(flag), flag);
    const old = activeEventFlags(v1230);
    for (const flag of [blockbuster2018Phase1, blockbuster2018Callout, lobbyStwBlockbuster]) assert.ok(!old.includes(flag), `12.30 has no ${flag}`);
  });
  assert.deepEqual(eventCard("deadpoolYacht1230").ranges, [[12493283, 13498980]]);
  assert.deepEqual(eventCard("blockbuster2020").ranges, [[12837456, 13649278]]);
});

test("12.40's Blockbuster grants 4.0's starting quests, but not 2018's tickets, llama or Event Store", () => {
  withConfig({ mode: "auto" }, () => inBuild(v1240, () => {
    assert.equal(isEventActive(blockbuster2020), true);
    assert.equal(isEventActive(blockbuster2018), false, "2018's run is over");
    assert.deepEqual(blockbusterEventQuests(), blockbusterQuests.filter((questId) => getQuest(questId)));
    assert.ok(blockbusterEventQuests().length > 0);
    assert.equal(findOffer("core_event_blockbuster_llama"), undefined);
    assert.notEqual(eventStoreInstanceNow(), "Blockbuster2018.STWSpecialEventStoreFront");
    // The heroes the event gives: Carbide (Landmark_Suit) and The Cloaked Star (Reactive_Rescue).
    const line = eventQuestLine(blockbuster2020);
    assert.ok(line.size > 0 && line.has("blockbusterquest_2018_reactive_raysignal"), JSON.stringify([...line]));
  }));
  withConfig({ mode: "auto" }, () => inBuild(v1230, () => assert.deepEqual(blockbusterEventQuests(), [])));
});

test("12.40 starts 2018's Blockbuster line over once; 4.x builds never do", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-1240-"));
  try {
    const store = createProfileStore(dir);
    const questItem = { templateId: "Quest:blockbusterquest_2018_reactive_raysignal", attributes: { quest_state: "Claimed" }, quantity: 1 };
    withConfig({ mode: "auto" }, () => {
      for (const build of [v40, v45]) {
        inBuild(build, () => {
          const session = openSession(store, "a1240000000000000000000000000001");
          session.profile("profile0").profile.items.old_raysignal = { ...questItem };
          assert.deepEqual(startEventRuns(session), [], build);
        });
      }
      inBuild(v1240, () => {
        const session = openSession(store, "a1240000000000000000000000000002");
        const tracker = session.profile("profile0");
        tracker.profile.items.old_raysignal = { ...questItem };
        assert.deepEqual(startEventRuns(session), ["old_raysignal"]);
        assert.ok(tracker.profile.coreMigrations.includes(`eventRun.${blockbuster2020}.${v1240}`));
        tracker.profile.items.new_raysignal = { ...questItem };
        assert.deepEqual(startEventRuns(session), [], "once a run");
      });
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("12.40's playlists: 12.11's held set and Gungame Reverse, Knockout Duos new, the Spy Games operations to 29 April", () => {
  assert.ok(apolloIntroBuilds.includes(Number(v1240)));
  assert.deepEqual(buildPlaylists[v1240].Playlist_Gungame_Reverse, [999, 16, 1, 1]);
  const ltm = (id) => ltms.find((entry) => entry.id === id);
  for (const id of ["teamRumbleSeason12", "arenaSolo", "arenaSquads", "creative", "tutorial", "battleLab", "operationDropzone", "operationKnockout",
    "tournamentS12Solo"]) assert.ok(inRange(ltm(id).builds, v1240), id);
  const duos = ltm("operationKnockoutDuos");
  assert.deepEqual([duos.playlistName, duos.builds], ["Playlist_Cobalt_Duos_P_Respawn", [Number(v1240), 13498980]]);
  assert.deepEqual(duos.playlistTeams, { maxTeamCount: 16, maxTeamSize: 2, maxSquadSize: 2 });
  for (const id of ["operationDropzone", "operationKnockout"]) {
    assert.ok(ltm(id).original.some(({ builds, start, end }) => builds[0] === Number(v1240) && start === "2020-04-15" && end === "2020-04-29"), id);
  }
});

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

test("12.40 keeps 12.30's Dungeons and the Pirate Llama for Adventure Tickets", () => {
  onReplay("2020-04-20T12:00:00Z", () => inBuild(v1240, () => {
    assert.ok(isEventActive(dungeons2020));
    assert.ok(activeEventFlags(v1240).includes("EventFlag.Starlight"));
    const llama = findOffer("core_event_pirate2020_llama");
    assert.deepEqual([llama?.price, llama?.currencySubType], [500, "AccountResource:eventcurrency_adventure"]);
  }));
  assert.deepEqual(eventCard("dungeons2020").ranges.at(-1)[1], 13649278, "to 13.00: Epic extended them to 30 June 2020");
});
