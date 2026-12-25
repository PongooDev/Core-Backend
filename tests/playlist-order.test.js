import { test } from "node:test";
import assert from "node:assert/strict";
import { ltmFrontEndPlaylists, ltms, ltmSchedule } from "../src/events/ltms.js";
import { orderPlaylists } from "../src/events/playlistorder.js";
import { textHotfixSection } from "../src/services/fortnite/texthotfix.js";
import { clientToken, post, send, startBackend } from "./helpers.js";

// The mode screen while All game modes is on (Core-Backend #591): Solo, Duos, Trios and Squads, then the lasting modes, then
// the limited-time ones by family; from 8.51 each group in a row of its own.
const builds = { "7.40": 5046157, "8.51": 6165369, "11.31": 10800459, "12.41": 12905909, "13.40": 14113327, "14.20": 14354056 };
const entryOf = (line) => ({
  name: /PlaylistName=(\w+)/.exec(line)[1],
  enabled: line.includes("bEnabled=true"),
  priority: Number(/DisplayPriority=(\d+)/.exec(line)[1]),
  row: line.includes("CategoryIndex=") ? Number(/CategoryIndex=(\d+)/.exec(line)[1]) : null
});
const listOf = async (backend, version) => {
  const token = await clientToken(backend.port);
  const ini = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/cloudstorage/system/DefaultGame.ini",
    headers: { authorization: `bearer ${token}`, "user-agent": `Fortnite/++Fortnite+Release-${version}-CL-${builds[version]} Windows/10.0.19045.1.256.64bit` } });
  return ini.body.split(/\r?\n/).filter((line) => line.startsWith("+FrontEndPlaylistData=")).map(entryOf);
};
const shown = (list) => list.filter(({ enabled }) => enabled).sort((a, b) => a.priority - b.priority);
const names = (list) => list.map(({ name }) => name.replace("Playlist_", ""));

test("All game modes: each build's list is in order, in three rows from 8.51, and off it is as before", async () => {
  const backend = await startBackend();
  try {
    const before = {};
    for (const version of Object.keys(builds)) before[version] = await listOf(backend, version);
    await post(backend.port, "/admin/api/matchmaking/config", undefined, { allGameModes: true });
    for (const version of Object.keys(builds)) {
      const list = shown(await listOf(backend, version));
      assert.equal(new Set(list.map(({ priority }) => priority)).size, list.length, `${version}: the client's sort keeps no order between equal priorities`);
      if (version === "7.40") {
        assert.ok(list.every(({ row }) => row === null), "7.40 has no rows to name");
        assert.deepEqual(names(list).filter((name) => name.startsWith("Default")), ["DefaultSolo", "DefaultDuo", "DefaultSquad"]);
        assert.ok(names(list).indexOf("Playground") < names(list).indexOf("Bling_Solo"));
        continue;
      }
      const row = (index) => names(list.filter((entry) => entry.row === index));
      assert.deepEqual(row(0), ["DefaultSolo", "DefaultDuo", "Trios", "DefaultSquad"], version);
      const lasting = row(1);
      assert.deepEqual(lasting, ["Playground", "BattleLab", "PlaygroundV2", "Papaya", "Respawn_24", "Tutorial_1"].filter((name) => lasting.includes(name)), version);
      assert.ok(["Playground", "PlaygroundV2", "Respawn_24"].every((name) => lasting.includes(name)), version);
      if (["13.40", "14.20"].includes(version)) assert.deepEqual(lasting.slice(0, 5), ["Playground", "BattleLab", "PlaygroundV2", "Papaya", "Respawn_24"], `${version}: Party Royale is in the second row`);
      assert.equal(row(0).length + lasting.length + row(2).length, list.length, `${version}: every mode has a row`);
      const at = row(2).indexOf("SolidGold_Solo");
      assert.deepEqual(row(2).slice(at, at + 4), ["SolidGold_Solo", "SolidGold_Duos", "SolidGold_Squads", "50v50SAU"], version);
    }
    await post(backend.port, "/admin/api/matchmaking/config", undefined, { allGameModes: false });
    for (const version of Object.keys(builds)) {
      assert.deepEqual(await listOf(backend, version), before[version], version);
      assert.ok(before[version].every(({ row }) => row === null), `${version}: the client's own rows`);
      assert.deepEqual(names(shown(before[version])).slice(0, 3), ["DefaultSolo", "DefaultDuo", "DefaultSquad"], version);
    }
  } finally {
    backend.close();
  }
});

test("a mode's versions are beside each other, Solo to the biggest teams, its Team Rumble with it", () => {
  const listed = ltmFrontEndPlaylists(builds["14.20"], { allGameModes: true }).filter(({ enabled }) => enabled)
    .sort((a, b) => a.priority - b.priority).map(({ name }) => name.replace("Playlist_", ""));
  const together = (...expected) => assert.deepEqual(listed.slice(listed.indexOf(expected[0]), listed.indexOf(expected[0]) + expected.length), expected);
  together("SolidGold_Solo", "SolidGold_Duos", "SolidGold_Squads", "50v50SAU", "Respawn_24_SolidGold");
  together("Cobalt_Duos_P_Respawn", "Cobalt_Squads_P_Respawn", "Rumble_Op", "Infiltration", "Uranium_P");
  together("Antares_Duos", "Antares_Squads", "Mira_Duos", "Mira_Squads");
  together("Cobalt_HT_Duos", "Cobalt_HT_Trios", "Cobalt_HT_Squads", "Hightower_12", "Hightower", "HighTower_Hydro", "HighTower_Hydro_12v12");
  together("Low_Solo", "Low_Duos", "Low_Squads", "Respawn_24_Low");
  together("Fill_Solo", "Fill_Duos", "Fill_Squads", "Respawn_20_Lava");
  together("Soaring_Solo", "Soaring_Duos", "Soaring_Squads", "Soaring_50s");
  together("Hightower_12", "Hightower", "HighTower_Hydro", "HighTower_Hydro_12v12");
  together("Nitrogen_Solo", "Nitrogen12_Duos", "Nitrogen14_Duos", "Nitrogen12_Trios");
});

test("Playground's tile has its own name on the builds that call it Creative, in the client's language", async () => {
  const key = "C8B4A3D94BCDD2A9F12C3BAC30759357";
  const lines = (build) => textHotfixSection(build).split("\r\n").filter((line) => line.includes(key));
  assert.deepEqual(lines(10708866), [], "11.30's lobby has Playground itself");
  for (const build of [10800459, 12905909, 14113327, 14354056]) {
    const [line, ...more] = lines(build);
    assert.deepEqual(more, []);
    assert.ok(line.startsWith(`+TextReplacements=(Category=Game,Namespace="",Key="${key}",NativeString="Creative",LocalizedStrings=(("ar",`));
    for (const text of ['("en","Playground")', '("de","Spielwiese")', '("ja","プレイグラウンド")', '("zh-CN","创造场")']) assert.ok(line.includes(text), text);
    assert.equal(line.match(/\("[\w-]+","[^"]+"\)/g).length, 15);
    assert.ok(!textHotfixSection(build).includes("F98FE95A467ADC16FD7C86819BEDA448"), "Creative keeps its name");
  }
  const backend = await startBackend();
  try {
    const token = await clientToken(backend.port);
    const ini = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/cloudstorage/system/DefaultGame.ini",
      headers: { authorization: `bearer ${token}`, "user-agent": `Fortnite/++Fortnite+Release-14.20-CL-14354056 Windows/10.0.19045.1.256.64bit` } });
    assert.ok(ini.body.includes(lines(14354056)[0]));
  } finally {
    backend.close();
  }
});

test("ordering drops and repeats nothing, and the panel's list has the same order", () => {
  const ordered = orderPlaylists(ltms);
  assert.equal(ordered.length, ltms.length);
  assert.equal(new Set(ordered).size, ltms.length);
  const panel = ltmSchedule({}).list.map(({ id }) => id);
  assert.deepEqual(panel, orderPlaylists(ltms.filter((ltm) => !ltm.tournament && !ltm.alwaysOn)).map(({ id }) => id));
  assert.equal(panel[0], "playground");
});
