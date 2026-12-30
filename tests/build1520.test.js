import { test } from "node:test";
import assert from "node:assert/strict";
import { eventCard } from "../src/admin/eventschedules.js";
import { inBuild } from "../src/builds/context.js";
import { getBuild, releasedOn, versionOf } from "../src/builds/detect.js";
import { battleBusGroupOf } from "../src/events/battlebus.js";
import { configureEvents } from "../src/events/events.js";
import { hasLtm, ltms } from "../src/events/ltms.js";
import { events1510FlagsNow } from "../src/events/snowdown.js";
import { epicPlaylistImageOf } from "../src/services/content/playlistimages.js";
import { send, startBackend, userLogin } from "./helpers.js";

// Fortnite 15.20 (CL-15070882, Update v15.20, 13 January 2021).
const v1520 = "15070882";
const v1510 = "15014719";
const userAgent = `Fortnite/++Fortnite+Release-15.20-CL-${v1520} Windows/10.0.19041.1.256.64bit`;

test("15.20 is known, with the season's builds and cards", () => {
  assert.equal(versionOf(v1520), "15.20");
  assert.equal(new Date(releasedOn(v1520)).toISOString().slice(0, 10), "2021-01-13");
  assert.equal(getBuild({ get: () => userAgent }), v1520);
  assert.equal(battleBusGroupOf(v1520).id, "build1500");
  for (const id of ["teamRumbleSeason15", "tournamentS15Solo", "arenaSolo", "creative", "battleLab", "partyRoyale"]) assert.equal(hasLtm(id, v1520), true, id);
  for (const id of ["snowdownShuffleDuos", "shuffleTiltedTaxisDuos"]) assert.deepEqual([hasLtm(id, v1520), hasLtm(id, v1510)], [false, true], id);
  for (const card of ["season15", "mandalorian", "frostnite2020", "season11Lobby", "partyRoyaleStage1250"]) assert.equal(eventCard(card).ranges.at(-1)[1], Number(v1520), card);
  assert.equal(eventCard("operationSnowdown1510").ranges.at(-1)[1], Number(v1510));
  configureEvents({ mode: "auto", seasonStarts: { 15: "2020-12-02" } });
  try {
    assert.deepEqual(events1510FlagsNow(new Date("2020-12-20T00:00:00Z"), v1520), [], "Operation: Snowdown is over");
  } finally {
    configureEvents(null);
  }
});

test("15.20's new playlists are a host's switches, and the ones gone from its paks aren't offered", () => {
  for (const id of ["floorIsLavaSoloSeason15", "floorIsLavaDuosSeason15", "floorIsLavaSquadsSeason15", "knockoutShuffleTrios", "creativeLtmBoltBash"]) {
    assert.deepEqual([hasLtm(id, v1520), hasLtm(id, v1510)], [true, false], id);
    const { defaultOn, playlistName } = ltms.find((ltm) => ltm.id === id);
    assert.ok(!defaultOn && epicPlaylistImageOf(playlistName, v1520), id);
  }
  for (const id of ["shockwaveSolo", "airRoyaleDuos16", "tiltedTaxisSquads12", "creativeSpyWithinGold"]) assert.ok(hasLtm(id, v1520), id);
  for (const id of ["rallyRoyaleSoloSeason15", "shuffleShockwaveDuos"]) assert.ok(!hasLtm(id, v1520), id);
});

test("a 15.20 client logs in on a fresh backend: every request of its start is answered, on the day the build came out", async () => {
  const backend = await startBackend();
  try {
    const { token, accountId } = await userLogin(backend.port, "Player1520");
    const request = async (method, path, body) => {
      const text = body === undefined ? undefined : JSON.stringify(body);
      const answer = await send({ host: "127.0.0.1", port: backend.port, method, path, headers: { "User-Agent": userAgent, Authorization: `bearer ${token}`,
        ...(text ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(text) } : {}) } }, text);
      assert.ok(answer.status < 300, `${method} ${path}: ${answer.status} ${JSON.stringify(answer.body).slice(0, 200)}`);
      return answer.body;
    };
    const mcp = (command, profile) => request("POST", `/fortnite/api/game/v2/profile/${accountId}/client/${command}?profileId=${profile}&rvn=-1`, {});
    await request("GET", `/fortnite/api/v2/versioncheck/Windows?version=${encodeURIComponent(`++Fortnite+Release-15.20-CL-${v1520}-Windows`)}`);
    const timeline = await request("GET", "/fortnite/api/calendar/v1/timeline");
    const { state, activeEvents } = timeline.channels["client-events"].states[0];
    assert.equal(state.seasonNumber, 15);
    assert.ok(activeEvents.some(({ eventType }) => eventType === "NewFire1"), "the Mandalorian");
    for (const [command, profile] of [["QueryProfile", "common_core"], ["ClientQuestLogin", "athena"], ["ClientQuestLogin", "campaign"], ["QueryProfile", "creative"],
      ["QueryProfile", "collections"], ["QueryProfile", "theater0"]]) assert.ok((await mcp(command, profile)).profileChanges.length, `${command} ${profile}`);
    const { storefronts } = await request("GET", "/fortnite/api/storefront/v2/catalog");
    assert.ok(storefronts.find(({ name }) => name === "BRWeeklyStorefront").catalogEntries.length > 0);
    const page = await request("GET", "/content/api/pages/fortnite-game");
    assert.ok(page.battleroyalenewsv2 && page.radiostations !== null);
    await request("GET", "/fortnite/api/cloudstorage/system/DefaultGame.ini");
    await request("GET", "/fortnite/api/storefront/v2/keychain?numKeysDownloaded=0");
  } finally {
    backend.close();
  }
});
