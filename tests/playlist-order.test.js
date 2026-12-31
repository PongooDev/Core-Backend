import { test } from "node:test";
import assert from "node:assert/strict";
import { configureEvents } from "../src/events/events.js";
import { ltmFrontEndPlaylists, ltms, ltmSchedule } from "../src/events/ltms.js";
import { orderPlaylists } from "../src/events/playlistorder.js";
import { textHotfixSection } from "../src/services/fortnite/texthotfix.js";
import { clientToken, post, send, startBackend } from "./helpers.js";

// The mode screen while All game modes is on (Core-Backend #591): Solo, Duos, Trios and Squads, then the lasting modes, then
// the limited-time ones by family; from 8.51 each group in a row of its own.
const builds = { "7.40": 5046157, "8.51": 6165369, "11.31": 10800459, "12.41": 12905909, "13.40": 14113327, "14.20": 14354056 };
const eventBuilds = { "14.30": 14456520, "14.40": 14550713, "14.50": 14643651, "14.60": 14786821 };
const entryOf = (line) => ({
  name: /PlaylistName=(\w+)/.exec(line)[1],
  enabled: line.includes("bEnabled=true"),
  priority: Number(/DisplayPriority=(\d+)/.exec(line)[1]),
  row: line.includes("CategoryIndex=") ? Number(/CategoryIndex=(\d+)/.exec(line)[1]) : null
});
const listOf = async (backend, version) => {
  const token = await clientToken(backend.port);
  const ini = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/cloudstorage/system/DefaultGame.ini",
    headers: { authorization: `bearer ${token}`, "user-agent": `Fortnite/++Fortnite+Release-${version}-CL-${builds[version] ?? eventBuilds[version]} Windows/10.0.19045.1.256.64bit` } });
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

test("14.40's Fortnitemares: Midas' Revenge is the first row and the regular modes the second, while the event and a mode of it are on", async () => {
  const backend = await startBackend();
  const midas = ["ArsenicCore_Solo", "ArsenicCore_Duos", "ArsenicCore_Squads"];
  const modes = (on, more = {}) => post(backend.port, "/admin/api/matchmaking/config", undefined,
    { modes: { midasRevengeSolo: on, midasRevengeDuos: on, midasRevengeSquads: on, ...more } });
  const event = (mode) => configureEvents(mode === "on" ? { mode: "custom", customFlags: ["EventFlag.LTE_Fortnitemares_2020"] } : { mode: "off" });
  // The client's rule: CategoryIndex, else the first row for a default playlist and the second for the rest.
  const rowsOf = async (version) => {
    const token = await clientToken(backend.port);
    const ini = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/fortnite/api/cloudstorage/system/DefaultGame.ini",
      headers: { authorization: `bearer ${token}`, "user-agent": `Fortnite/++Fortnite+Release-${version}-CL-${eventBuilds[version]} Windows/10.0.19045.1.256.64bit` } });
    const lines = ini.body.split(/\r?\n/).filter((line) => line.startsWith("+FrontEndPlaylistData="));
    const row = (line) => entryOf(line).row ?? (line.includes("bIsDefaultPlaylist=true") ? 0 : 1);
    const on = lines.filter((line) => entryOf(line).enabled);
    return { lines, on: names(shown(on.map(entryOf))).sort(), rows: [0, 1, 2].map((index) => names(shown(on.filter((line) => row(line) === index).map(entryOf)))),
      defaults: names(on.filter((line) => line.includes("bIsDefaultPlaylist=true")).map(entryOf)) };
  };
  try {
    await modes(true);
    event("off");
    const off = await rowsOf("14.40");
    const other = await rowsOf("14.30");
    const next = await rowsOf("14.50");
    assert.deepEqual(off.rows[0], ["DefaultSolo", "DefaultDuo", "DefaultSquad", "50v50"]);
    assert.ok(off.lines.every((line) => !line.includes("CategoryIndex")), "event off: the client's own rows");
    assert.ok(midas.every((name) => off.rows[1].includes(name)));

    event("on");
    const on = await rowsOf("14.40");
    assert.deepEqual(on.rows[0], midas);
    assert.deepEqual(on.rows[1].slice(0, 4), ["DefaultSolo", "DefaultDuo", "DefaultSquad", "50v50"]);
    assert.deepEqual(on.rows[1].slice(4), off.rows[1].filter((name) => !midas.includes(name)), "the other modes stay, in their order");
    assert.deepEqual(on.on, off.on, "no mode comes or goes");
    assert.deepEqual(on.defaults, off.defaults, "the lobby still opens on Solo");
    assert.deepEqual(on.lines.map((line) => line.replace(/, CategoryIndex=\d/, "")), off.lines, "the rows are all that changes");
    assert.deepEqual((await rowsOf("14.30")).lines, other.lines, "another build");
    // 14.50 lists the modes only once the host switches them on.
    assert.deepEqual((await rowsOf("14.50")).rows[0], next.on.includes(midas[0]) ? midas : next.rows[0]);

    await modes(true, { midasRevengeDuos: false });
    assert.deepEqual((await rowsOf("14.40")).rows[0], ["ArsenicCore_Solo", "ArsenicCore_Squads"]);
    // The mode's fog playlists are in its row (#598); Battle Lab's stay in the second.
    await modes(true, { midasRevengeSoloThickFog: true, midasRevengeDuosThinFog: true, battleLabFortnitemares: true });
    const variants = await rowsOf("14.40");
    assert.deepEqual([...variants.rows[0]].sort(), [...midas, "ArsenicCore_Solo_MaxFog", "ArsenicCore_Duos_MinFog"].sort());
    assert.ok(variants.rows[1].includes("BattleLab_Fortnitemares_MedFog"));
    await modes(true, { midasRevengeSoloThickFog: false, midasRevengeDuosThinFog: false, battleLabFortnitemares: false });

    await modes(false);
    const without = await rowsOf("14.40");
    event("off");
    assert.deepEqual(without.lines, (await rowsOf("14.40")).lines, "none of its modes on: as with the event off");
    assert.deepEqual(without.rows[0], ["DefaultSolo", "DefaultDuo", "DefaultSquad", "50v50"]);

    await post(backend.port, "/admin/api/matchmaking/config", undefined, { allGameModes: true });
    const all = await rowsOf("14.40");
    event("on");
    const allOn = await rowsOf("14.40");
    assert.deepEqual(allOn.rows[0].slice(0, 3), midas);
    assert.equal(allOn.rows[0].length, 9, "with its fog playlists (#598)");
    assert.ok(allOn.rows[0].every((name) => /^ArsenicCore_/.test(name)));
    assert.deepEqual(allOn.rows[1], [...all.rows[0], ...all.rows[1]].filter((name) => !name.includes("ArsenicCore_")));
    assert.deepEqual(allOn.on, all.on);
  } finally {
    configureEvents(null);
    backend.close();
  }
});

test("a mode's versions are beside each other, Solo to the biggest teams, its Team Rumble with it", () => {
  const listed = ltmFrontEndPlaylists(builds["14.20"], { allGameModes: true }).filter(({ enabled }) => enabled)
    .sort((a, b) => a.priority - b.priority).map(({ name }) => name.replace("Playlist_", ""));
  const together = (...expected) => assert.deepEqual(listed.slice(listed.indexOf(expected[0]), listed.indexOf(expected[0]) + expected.length), expected);
  together("SolidGold_Solo", "SolidGold_Duos", "SolidGold_Squads", "50v50SAU", "Respawn_24_SolidGold");
  together("Cobalt_Duos_P_Respawn", "Cobalt_Squads_P_Respawn", "Rumble_Op", "Infiltration", "Uranium_P");
  together("Mira_Duos", "Mira_Trios", "Mira_Squads", "Antares_Duos", "Antares_Squads");
  together("Cobalt_HT_Duos", "Cobalt_HT_Trios", "Cobalt_HT_Squads", "Hightower_12", "Hightower", "HighTower_Hydro", "HighTower_Hydro_12v12");
  together("Low_Solo", "Low_Duos", "Low_Squads", "Respawn_24_Low");
  together("Fill_Solo", "Melt_Solo", "Fill_Duos", "Melt_Duos", "Melt_Trios", "Fill_Squads", "Melt_Squads",
    "MeltDisarmed_Solo", "MeltDisarmed_Duos", "MeltDisarmed_Trios", "MeltDisarmed_Squads", "Respawn_20_Lava");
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
    // Its loading screen: the name and the description.
    for (const [own, native, english] of [["7015F99A4E701EA3B03B19982A4DF4DB", "Creative", "Playground"],
      ["D15545C1484E6F982566289FB8E70EE2", "Creative mode is all about friends hanging out and having fun on the Battle Royale island. ",
        "Playground mode is all about friends hanging out and having fun on the Battle Royale island."]]) {
      const loading = textHotfixSection(build).split("\r\n").filter((text) => text.includes(own));
      assert.equal(loading.length, 1);
      assert.ok(loading[0].includes(`NativeString="${native}"`) && loading[0].includes(`("en","${english}")`), own);
      assert.equal(loading[0].match(/\("[\w-]+","[^"]+"\)/g).length, 15);
    }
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
  assert.deepEqual(panel, orderPlaylists(ltms.filter((ltm) => !ltm.tournament && !ltm.alwaysOn && !ltm.shuffleOnly && !ltm.introOnly)).map(({ id }) => id));
  assert.equal(panel[0], "playground");
});
