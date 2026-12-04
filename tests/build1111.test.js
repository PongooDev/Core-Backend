import { test } from "node:test";
import assert from "node:assert/strict";
import { allowedBuildList } from "../src/builds/allowed.js";
import { inBuild } from "../src/builds/context.js";
import { releasedOn, versionOf } from "../src/builds/detect.js";
import { apolloIntroRuntimeOptions } from "../src/events/apollointro.js";
import { buildPlaylists } from "../src/events/buildplaylists.js";
import { season11Fortnitemares1 } from "../src/events/doortodarkness.js";
import { activeEventFlags, configureEvents, halloween2019, lobbySeason11, lteFortnitemares2019, ltmHyena } from "../src/events/events.js";
import { ltms } from "../src/events/ltms.js";
import { athenaChallengeBundles, athenaCosmetics, athenaSeason, getAthenaQuest } from "../src/gamedata/athena.js";
import { getItem } from "../src/gamedata/items.js";
import { dataBuild } from "../src/gamedata/read.js";
import { isForeignTemplate } from "../src/gamedata/templates.js";
import { teamsOfPlaylist } from "../src/matchmaking/service.js";
import { lockerCosmetics } from "../src/profiles/athena.js";
import { arenaSeasonOf } from "../src/tournaments/arena.js";
import { send, startBackend, userLogin } from "./helpers.js";

// Fortnite 11.11 (CL-10082788, Update v11.11, 13 November 2019), Chapter 2 Season 1's fourth build, on its own data
// (gamedata/10082788).
const v1111 = "10082788";
const v1110 = "9901083";
const userAgent1111 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-11.11-CL-10082788";
const withConfig = (config, run) => {
  configureEvents(config);
  try {
    return run();
  } finally {
    configureEvents(null);
  }
};

test("11.11 is CL-10082788 on its own data, Chapter 2 Season 1's Battle Pass and feats as 11.10's", () => {
  assert.equal(versionOf(v1111), "11.11");
  assert.deepEqual(allowedBuildList(["11.11"]), [v1111]);
  assert.equal(dataBuild(v1111), v1111);
  assert.equal(dataBuild(v1110), v1110, "11.10 keeps its own data");
  assert.equal(releasedOn(v1111), Date.UTC(2019, 10, 13));
  const pass = (build) => inBuild(build, () => [athenaSeason().bookFreeRewards, athenaSeason().bookPaidRewards, athenaSeason().punchCard, athenaSeason().restedXp]);
  assert.deepEqual(pass(v1111), pass(v1110));
  const feats = (build) => inBuild(build, () => athenaChallengeBundles().season11_feat_bundle.careerQuests);
  assert.deepEqual(feats(v1111), feats(v1110));
});

test("11.11's data: the Imperial Stormtrooper and Space Groove, six Grenades a slot, the gas pumps' challenge", () => {
  const now = inBuild(v1111, athenaCosmetics);
  const before = inBuild(v1110, athenaCosmetics);
  assert.deepEqual(Object.keys(now).filter((id) => !before[id]), ["AthenaCharacter:cid_613_athena_commando_m_columbus_7y4qe", "AthenaMusicPack:musicpack_037_extraterrestrial"]);
  assert.deepEqual([v1110, v1111].map((build) => inBuild(build, () => getItem("Weapon:athena_grenade").maxStackSize)), [10, 6]);
  const pumps = (build) => inBuild(build, () => getAthenaQuest("quest_s11_w05_10").objectives[0]);
  assert.deepEqual([pumps(v1110).count, pumps(v1111).count, pumps(v1111).stat], [1, 3, "destroy_explosive_gaspump"]);
});

test("11.11 keeps 11.10's lobby, intro, Team Rumble, Playground, Creative and Arena; Fortnitemares and its modes are over", () => {
  withConfig({ mode: "auto" }, () => {
    const flags = activeEventFlags(v1111);
    for (const flag of [lobbySeason11, season11Fortnitemares1]) assert.ok(flags.includes(flag), flag);
    for (const flag of [halloween2019, lteFortnitemares2019, ltmHyena]) assert.equal(flags.includes(flag), false, flag);
  });
  assert.deepEqual(apolloIntroRuntimeOptions(v1111, {}), ["bEnableApolloIntro=true"]);
  for (const id of ["teamRumbleSeason11", "playgroundV2", "creative", "arenaSolo", "arenaSquads"]) {
    const [first, last] = ltms.find((ltm) => ltm.id === id).builds;
    assert.ok(first <= Number(v1111) && Number(v1111) <= last, id);
  }
  assert.equal(arenaSeasonOf(v1111), 11);
  assert.deepEqual(buildPlaylists[v1111], { ...buildPlaylists[v1110], Playlist_Crucible_Solo: [997, 1, 1, 1], Playlist_DADBRO_Squads: [1069, 1, 16, 4] });
  assert.deepEqual(teamsOfPlaylist(1069, v1111), { maxTeamCount: 1, maxTeamSize: 16, maxSquadSize: 4 });
});

test("11.11 answers its login: the timeline, the content page, the hotfix, the catalog, the profiles, the world, the friends", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "EyeLand1111");
    const headers = { "User-Agent": userAgent1111, Authorization: `bearer ${player.token}`, "Content-Type": "application/json" };
    const go = (method, urlPath, body) => send({ host: "127.0.0.1", port: backend.port, method, path: urlPath, headers }, body ? JSON.stringify(body) : undefined);
    const { state, activeEvents } = (await go("GET", "/fortnite/api/calendar/v1/timeline")).body.channels["client-events"].states[0];
    assert.deepEqual([state.seasonNumber, state.seasonTemplateId], [11, "AthenaSeason:athenaseason11"]);
    const active = activeEvents.map(({ eventType }) => eventType);
    for (const flag of [lobbySeason11, season11Fortnitemares1]) assert.ok(active.includes(flag), flag);
    for (const flag of [halloween2019, lteFortnitemares2019, ltmHyena]) assert.equal(active.includes(flag), false, flag);
    const options = await go("GET", "/fortnite/api/cloudstorage/system/DefaultRuntimeOptions.ini");
    for (const line of ["bEnableApolloIntro=true", "bShowFeatsOnClient=true"]) assert.ok(String(options.body).split("\r\n").includes(line), line);
    const page = (await go("GET", "/content/api/pages/fortnite-game")).body;
    assert.deepEqual(page.dynamicbackgrounds.backgrounds.backgrounds.map(({ key, stage }) => [key, stage]), [["lobby", "season11"], ["vault", "season11"]]);
    const names = (await go("GET", "/fortnite/api/storefront/v2/catalog")).body.storefronts.map(({ name }) => name);
    for (const name of ["BRSeason11", "BRDailyStorefront", "BRWeeklyStorefront", "STWSpecialEventStoreFront", "CurrencyStorefront"]) assert.ok(names.includes(name), name);
    const athena = await go("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/ClientQuestLogin?profileId=athena&rvn=-1`, {});
    assert.equal(athena.body.profileChanges[0].profile.stats.attributes.season_num, 11);
    assert.equal((await go("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/ClientQuestLogin?profileId=campaign&rvn=-1`, {})).status, 200);
    assert.equal((await go("GET", "/fortnite/api/game/v2/world/info")).status, 200);
    for (const route of [`/friends/api/v1/${player.accountId}/summary`, `/friends/api/v1/${player.accountId}/blocklist`,
      `/friends/api/v1/${player.accountId}/recent/Fortnite`, `/friends/api/v1/${player.accountId}/settings`,
      `/presence/api/v1/Fortnite/${player.accountId}/last-online`]) assert.equal((await go("GET", route)).status, 200, route);
    assert.throws(() => backend.unknownLog(v1111), "no request went unanswered");
  } finally {
    backend.close();
  }
});

// Five outfits' built-in emotes are bNeverPersisted from 11.11 on: earlier builds keep them in the locker all accounts share.
test("11.11's built-in emotes: not in its locker, and kept for the builds before it", () => {
  const builtIn = ["eid_lasagnaflex", "eid_mechpeely", "eid_peelybones", "eid_suckerpunch", "eid_switchthewitch"].map((id) => `AthenaDance:${id}`);
  const locker = (build) => inBuild(build, lockerCosmetics);
  for (const id of builtIn) {
    assert.deepEqual([locker(v1110).includes(id), locker(v1111).includes(id)], [true, false], id);
    assert.deepEqual([v1110, v1111].map((build) => inBuild(build, () => isForeignTemplate(id))), [false, true], id);
  }
});
