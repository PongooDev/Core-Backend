import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { buildVersions } from "../src/builds/detect.js";
import { hasLtm, ltmIds, ltms } from "../src/events/ltms.js";
import { imageHostOf, isImageHost } from "../src/services/content/imagehosts.js";
import { contentPage } from "../src/services/content/pages.js";
import { epicPlaylistImageOf, epicPlaylistImages, playlistImageModes, playlistImagePath, playlistImagesFor, playlistInformationFor } from "../src/services/content/playlistimages.js";
import { get, post, send, startBackend } from "./helpers.js";

// Core-Backend #260: 4.0's mode select tiles read the content page's playlistimages.playlistimages.images[]
// {playlistname, image} (services/content/playlistimages.js); the admin panel sets a playlist's own picture.
const v40 = "4039451";
const v41 = "4053532";
const v36 = "4019403";
const v530 = "4305896";
const v540 = "4352937";

const admin = (backend, url, body) => (body === undefined ? get(backend.port, `/admin/api${url}`) : post(backend.port, `/admin/api${url}`, undefined, body));
const pageFor = (port, changelist) => send({ host: "127.0.0.1", port, method: "GET", path: "/content/api/pages/fortnite-game",
  headers: { "User-Agent": `Fortnite/++Fortnite+Release-4.0-CL-${changelist} Windows/10.0.19045.1.768.64bit` } });
const imageOf = (page, playlistName) => page.playlistimages.playlistimages.images.find((entry) => entry.playlistname === playlistName)?.image;

function png(width, height) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (data) => {
    let c = 0xffffffff;
    for (const byte of data) c = crcTable[(c ^ byte) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([length, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", header),
    chunk("IDAT", zlib.deflateSync(Buffer.alloc(height * (width * 3 + 1)))), chunk("IEND", Buffer.alloc(0))]);
}

test("every playlist of 4.0 on has a tile entry: the default modes and the LTMs, each once", () => {
  const names = playlistImageModes().map(({ playlistName }) => playlistName);
  assert.equal(new Set(names).size, names.length);
  for (const name of ["Playlist_DefaultSolo", "Playlist_DefaultDuo", "Playlist_DefaultSquad"]) assert.ok(names.includes(name), name);
  for (const ltm of ltms.filter((entry) => entry.playlistName && (typeof entry.builds[1] !== "number" || entry.builds[1] >= Number(v40)))) {
    assert.ok(names.includes(ltm.playlistName), ltm.playlistName);
  }
  // Every Epic picture is a playlist the list has, on this backend (PongooDev/CoreV2#1017).
  for (const [name, url] of Object.entries(epicPlaylistImages)) {
    assert.ok(names.includes(name), name);
    assert.match(url, /^\/content\/api\/playlist-images\/[\w.()-]+-[0-9a-f]{40}\.(png|jpg)$/);
  }
});

test("4.0 and 4.1 get Epic's pictures per playlist; 3.6 and older get no section", () => {
  for (const build of [v40, v41]) {
    const page = contentPage(undefined, undefined, build);
    assert.equal(page.playlistimages._title, "playlistimages");
    const { images, _type } = page.playlistimages.playlistimages;
    assert.equal(_type, "PlaylistImageList");
    const byName = Object.fromEntries(images.map((entry) => [entry.playlistname, entry]));
    assert.equal(byName.Playlist_DefaultSolo.image, epicPlaylistImages.Playlist_DefaultSolo);
    assert.equal(byName.Playlist_DefaultSolo._type, "PlaylistImageEntry");
    assert.equal(byName.Playlist_50v50.image, epicPlaylistImages.Playlist_50v50);
    assert.notEqual(byName.Playlist_DefaultSolo.image, byName.Playlist_DefaultSquad.image, "each mode its own picture");
    assert.equal(byName.Playlist_SkySupply_Duos, undefined, "a playlist without a picture keeps the game's default");
    for (const entry of images) assert.ok(page._images_.includes(entry.image), "precached");
  }
  for (const build of [v36, "3541083", undefined]) assert.equal(contentPage(undefined, undefined, build).playlistimages, undefined, String(build));
  assert.equal(playlistImagesFor(v36), undefined);
});

test("a host's own picture replaces Epic's, an upload on the address the client asked on", () => {
  const section = playlistImagesFor(v40, { Playlist_DefaultSolo: "https://example.com/solo.png",
    Playlist_SkySupply_Duos: "/content/api/news-images/0123456789abcdef0123456789abcdef.png" }, "http://127.0.0.1:3551");
  const byName = Object.fromEntries(section.playlistimages.images.map((entry) => [entry.playlistname, entry.image]));
  assert.equal(byName.Playlist_DefaultSolo, "https://example.com/solo.png");
  assert.equal(byName.Playlist_SkySupply_Duos, "http://127.0.0.1:3551/content/api/news-images/0123456789abcdef0123456789abcdef.png");
  assert.equal(byName.Playlist_DefaultDuo, `http://127.0.0.1:3551${epicPlaylistImages.Playlist_DefaultDuo}`, "Epic's on that address too");
});

test("the admin panel sets, validates and resets a playlist's picture, and keeps its upload (#260)", async () => {
  const backend = await startBackend();
  try {
    const initial = await admin(backend, "/news");
    const solo = initial.body.playlistImages.find((mode) => mode.playlistName === "Playlist_DefaultSolo");
    assert.deepEqual(solo, { playlistName: "Playlist_DefaultSolo", name: "Solo", epic: epicPlaylistImages.Playlist_DefaultSolo, custom: "" });

    // Only http(s) URLs or uploads, and only the playlists the panel lists.
    for (const image of ["javascript:alert(1)", "file:///C:/Windows/win.ini", "ftp://example.com/a.png", "/content/api/news-images/../settings.json",
      "<img src=x onerror=alert(1)>"]) {
      assert.equal((await admin(backend, "/news", { playlistImages: { Playlist_DefaultSolo: image } })).status, 400, image);
    }
    assert.equal((await admin(backend, "/news", { playlistImages: { Playlist_Nope: "https://example.com/a.png" } })).status, 400);

    const saved = await admin(backend, "/news", { playlistImages: { Playlist_DefaultSolo: "https://example.com/solo.png" } });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.playlistImages.find((mode) => mode.playlistName === "Playlist_DefaultSolo").custom, "https://example.com/solo.png");
    assert.equal(imageOf((await pageFor(backend.port, v40)).body, "Playlist_DefaultSolo"), "https://example.com/solo.png");

    // An upload, served by the backend, survives a news picture change (pruning keeps what the playlists use).
    const uploaded = await admin(backend, "/news/image", { data: png(1024, 512).toString("base64") });
    assert.equal(uploaded.status, 200);
    assert.equal((await admin(backend, "/news", { playlistImages: { Playlist_50v50: uploaded.body.image } })).status, 200);
    await admin(backend, "/news", { battleRoyaleNews: { title: "Hi", body: "There", image: "" } });
    const name = uploaded.body.image.split("/").pop();
    assert.ok(fs.existsSync(path.join(backend.dataDir, "news-images", name)), "the playlist's upload is kept");
    assert.equal(imageOf((await pageFor(backend.port, v40)).body, "Playlist_50v50"), `http://127.0.0.1:${backend.port}${uploaded.body.image}`);
    assert.equal(imageOf((await pageFor(backend.port, v40)).body, "Playlist_DefaultSolo"), "https://example.com/solo.png", "the other one stays");

    // Reset: Epic's picture again, and the upload no one uses goes.
    const reset = await admin(backend, "/news", { playlistImages: { Playlist_DefaultSolo: null, Playlist_50v50: "" } });
    assert.ok(reset.body.playlistImages.every((mode) => mode.custom === ""));
    assert.equal(fs.existsSync(path.join(backend.dataDir, "news-images", name)), false);
    assert.equal(imageOf((await pageFor(backend.port, v40)).body, "Playlist_DefaultSolo"), `http://127.0.0.1:${backend.port}${epicPlaylistImages.Playlist_DefaultSolo}`);
  } finally {
    backend.close();
  }
});

// Core-Backend #319: every LTM the backend offers on a build with tile pictures has Epic's picture, but the two Epic never
// ran (Sky Supply, Impact), which keep the default one unless the host sets one.
test("every LTM of 4.0 on has Epic's tile picture but Sky Supply and Impact (#319)", () => {
  const without = playlistImageModes().filter(({ epic }) => !epic).map(({ playlistName }) => playlistName).sort();
  // 6.10's default modes with glider redeploy and its tournament playlists had no tile of their own either, nor 6.20's
  // Fortnitemares tournament playlists, nor 6.30's Scavenger Pop-Up Cup ones, nor 7.20's Ice Storm ones. 6.20's Fortnitemares modes have Epic's (#348,
  // below). 7.00's Creative (Playlist_PlaygroundV2) and 7.30's NFL Rumble (Playlist_Omaha) have the tiles Epic's later page
  // names for them (below). 7.30's Party at Pleasant Park (Playlist_Music_Highest) has none: that page names its playlist only
  // with a later event's tile, and no Showtime tile of Epic's was found (🟡 the default tile until the host sets one).
  // 8.40's Air Royale (Playlist_Goose_Duos) and Food Fight: Deep Fried (Playlist_Barrier_16_B_Lava) have Epic's (#422), and
  // 8.50's Endgame (Playlist_Ashton_*) the page's Playlist_Ashton_Sm tile, and 9.21's Horde Rush (Playlist_Mash_Squads) its
  // 09BR_LTM_HordeRush_Mode_Tile (#446), 9.01's Wick's Bounty (Playlist_Wax_*) its WicksBounty_Announce_PlaylistTile and 9.10's
  // Unvaulted (Playlist_Unvaulted_Squads) BR_LTM_Unvaulted, and 9.30's 14 Days of Summer modes their 09BR_14DoS_LTM_* tiles (#453).
  // 9.00's Trios (Playlist_Trios) has Season 9's 09BR_Launch_ModeTiles_Trios (#478). 10.00's Arsenal has none
  // (Playlist_Gungame_Reverse: the CDN's only gun game tile is 9.30's 14 Days of Summer 09BR_14DoS_LTM_GunGame_ModeTile),
  // nor 10.00's Arena Trios (Playlist_ShowdownAlt_Trios, #462), like the Solo and Duos of the same tournament family, nor
  // 10.10's tournament Trios (Playlist_ShowdownTournament_Trios, #465), whose tiles are tournamentinformation's.
  // 10.40's Creative island modes (#466) have no tile of Epic's recorded either (🟡 the default tile until the host sets one), nor
  // 11.31's Winterfest One Shot Duos (Playlist_Low_Duos) and 13.30's Solo (Playlist_Low_Solo), theirs from 13.00's page only. 11.31's Battle Lab has its 11BR_BattleLabs_PlaylistTile (#1017).
  // 12.21's Spy Games Operations (Playlist_Rumble_Op, Playlist_Cobalt_Squads_P_Respawn, and 12.40's Playlist_Cobalt_Duos_P_Respawn) have none on Core's page yet (🟡 the
  // default tile). 12.50's Party Royale (Playlist_Papaya) and Operation: Payload (Playlist_Uranium_P) have Epic's tiles from 12.50's page
  // only (expectedTile below), none on earlier builds'. 12.60's Operation: Infiltration (Playlist_Infiltration) has Epic's
  // from 12.60's page only (expectedTile below), none on earlier builds'. 12.61's The Device (Playlist_Fritter_40) has Epic's from
  // 12.61's page only (expectedTile below), and 13.20's Close Encounters Squads (Playlist_Close_Squads) and Unvaulted Duos theirs
  // from 13.20's only, and 13.30's Payback! Duos (Playlist_RespawnPB_Duos) from 13.30's only, and Knockout: Shuffle's and Air Raid's (Playlist_Mira_*, Playlist_Antares_*) and Tank Battle's Solo and Duos from 13.40's only.
  // 14.10's Marvel Knockout (Playlist_Cobalt_HT_*) and Marvel Standoff (Playlist_Hightower*) have theirs from 14.10's only, Marvel Takeover (Playlist_HighTower_Hydro*) from 14.20's only, Rally Royale (Playlist_Argon_*) and Takeover (Playlist_Hydrogen*) from 14.30's only, and Fortnitemares (Playlist_ArsenicCore_*) from 14.40's only.
  // 13.40's Fishing Frenzy (Playlist_Polaris_Solo), Rags to Riches (Playlist_Titanium_*) and Buckle Up! (Playlist_Nitrogen*) have theirs from 13.40's only.
  assert.deepEqual(without.filter((name) => !name.startsWith("Playlist_Creative_")), ["Playlist_Antares_Duos", "Playlist_Antares_Squads", "Playlist_Argon_HighTower_Duos", "Playlist_Argon_HighTower_Duos_16", "Playlist_Argon_HighTower_Solo", "Playlist_Argon_HighTower_Solo_16", "Playlist_Argon_HighTower_Squads", "Playlist_Argon_HighTower_Squads_16", "Playlist_ArsenicCore_Duos", "Playlist_ArsenicCore_Solo", "Playlist_ArsenicCore_Squads", "Playlist_Close_Squads", "Playlist_Cobalt_Duos_P_Respawn", "Playlist_Cobalt_HT_Duos", "Playlist_Cobalt_HT_Squads", "Playlist_Cobalt_HT_Trios", "Playlist_Cobalt_Squads_P_Respawn",
    "Playlist_Deimos_DuoShow", "Playlist_Deimos_Duo_WinterShow", "Playlist_Deimos_SoloShow", "Playlist_Deimos_Solo_WinterShow",
    "Playlist_Deimos_SquadShow", "Playlist_Deimos_Squad_WinterShow", "Playlist_Fritter_40", "Playlist_GRD_Duos", "Playlist_GRD_Solo", "Playlist_GRD_Squads", "Playlist_Gungame_Reverse",
    "Playlist_HighTower_Hydro", "Playlist_HighTower_Hydro_12v12", "Playlist_Hightower", "Playlist_Hightower_12", "Playlist_Hydrogen", "Playlist_Hydrogen8v8", "Playlist_Impact_Duos", "Playlist_Impact_Solo", "Playlist_Impact_Squads", "Playlist_Infiltration", "Playlist_Low_Duos", "Playlist_Low_Solo", "Playlist_Mira_Duos", "Playlist_Mira_Squads", "Playlist_Music_Highest", "Playlist_Nickel_Trios", "Playlist_Nitrogen12_Duos", "Playlist_Nitrogen12_Trios", "Playlist_Nitrogen14_Duos", "Playlist_Nitrogen_Solo", "Playlist_Papaya", "Playlist_Polaris_Solo", "Playlist_RespawnPB_Duos", "Playlist_Respawn_24_Low", "Playlist_Respawn_24_SolidGold", "Playlist_Respawn_24_Unvaulted", "Playlist_Respawn_24_Vamp", "Playlist_Rumble_Op",
    "Playlist_ShowdownAlt_Duos", "Playlist_ShowdownAlt_Solo", "Playlist_ShowdownAlt_Squads",
    "Playlist_ShowdownAlt_Trios", "Playlist_ShowdownTournament_CobaltHT_Duos", "Playlist_ShowdownTournament_CobaltHT_Trios", "Playlist_ShowdownTournament_Duos", "Playlist_ShowdownTournament_Solo", "Playlist_ShowdownTournament_Squads",
    "Playlist_ShowdownTournament_Trios", "Playlist_Showdown_Duos", "Playlist_Showdown_Solo", "Playlist_Showdown_Squads", "Playlist_SkySupply",
    "Playlist_SkySupply_Duos", "Playlist_SkySupply_Squads", "Playlist_Tank_Duos", "Playlist_Tank_Solo", "Playlist_Titanium_Duos", "Playlist_Titanium_Solo", "Playlist_Titanium_Squads", "Playlist_Unvaulted_Duos", "Playlist_Uranium_P"]);
  const score = "/content/api/playlist-images/BR05_LobbyTile_LTM_ScoreRoyale-1024x512-b608aaf7840cdf6b7a702c5cbe1848a2247516d6.jpg";
  for (const name of ["Playlist_Score_Solo", "Playlist_Score_Duos", "Playlist_Score_Squads"]) assert.equal(epicPlaylistImages[name], score, name);
  // Season 5's others, as Epic's page of 28 August 2018 named them.
  assert.match(epicPlaylistImages.Playlist_Steady_Duos, /BR05_LobbyTile_LTM-Steady-Storm-/);
  assert.match(epicPlaylistImages.Playlist_FlyExplosives_Solo, /BR05_LTM_FlyExplosives-/);
  assert.match(epicPlaylistImages.Playlist_Soaring_50s, /BR05_LTM_Soaring50s-/);
  assert.equal(epicPlaylistImages.Playlist_50v50SAU, epicPlaylistImages.Playlist_SolidGold_Squads, "50v50 Solid Gold has Solid Gold's tile");
  assert.match(epicPlaylistImages.Playlist_Close_Squad, /BR04_LTM_CloseEncounters-/);
  assert.match(epicPlaylistImages.Playlist_Bling_Squads, /08BR_HighStakes_ModeTile-/);
});

test("5.30 gets Score Royale's own tile in playlistimages, and 5.0 to 5.30 every Season 5 LTM's (#319)", () => {
  const page = contentPage(undefined, undefined, v530);
  assert.equal(page.playlistinformation, undefined, "5.30 reads playlistimages only");
  const byName = Object.fromEntries(page.playlistimages.playlistimages.images.map((entry) => [entry.playlistname, entry.image]));
  for (const name of ["Playlist_Score_Solo", "Playlist_Score_Duos", "Playlist_Score_Squads", "Playlist_SolidGold_Duos", "Playlist_50v50SAU",
    "Playlist_Playground", "Playlist_50v50"]) {
    assert.equal(byName[name], epicPlaylistImages[name], name);
    assert.ok(page._images_.includes(byName[name]), `${name} precached`);
  }
  for (const build of ["4214610", "4240749", "4288479"]) {
    const images = contentPage(undefined, undefined, build).playlistimages.playlistimages.images.map((entry) => entry.playlistname);
    for (const name of ["Playlist_FlyExplosives_Squads", "Playlist_Steady_Solo", "Playlist_Soaring_50s", "Playlist_Snipers"]) assert.ok(images.includes(name), `${build} ${name}`);
  }
});

// Core-Backend #321: 5.40 reads playlistinformation (playlist_info.playlists[] {playlist_name, image, special_border}), not
// playlistimages, so every 5.40 tile kept the default picture.
test("5.40 gets playlistinformation: every mode's picture, The Getaway's with the High Stakes border (#321)", () => {
  const page = contentPage(undefined, undefined, v540);
  assert.equal(page.playlistimages, undefined, "5.40 has no playlistimages reader");
  const section = page.playlistinformation;
  assert.equal(section._title, "playlistinformation");
  assert.equal(section.frontend_matchmaking_header_style, "None");
  assert.equal(section.frontend_matchmaking_header_text, "");
  assert.equal(section.playlist_info._type, "Playlist Information");
  const byName = Object.fromEntries(section.playlist_info.playlists.map((entry) => [entry.playlist_name, entry]));
  assert.deepEqual(byName.Playlist_DefaultSolo, { image: epicPlaylistImages.Playlist_DefaultSolo, playlist_name: "Playlist_DefaultSolo",
    special_border: "None", _type: "FortPlaylistInfo" });
  for (const name of ["Playlist_DefaultDuo", "Playlist_DefaultSquad", "Playlist_50v50", "Playlist_Playground", "Playlist_Soaring_50s",
    "Playlist_50v50SAU", "Playlist_Close_Squad", "Playlist_Close_Solo", "Playlist_Close_Duos"]) {
    assert.equal(byName[name].image, epicPlaylistImages[name], name);
    assert.equal(byName[name].special_border, "None", name);
  }
  for (const name of ["Playlist_Bling_Squads", "Playlist_Bling_Duos", "Playlist_Bling_Solo"]) {
    assert.equal(byName[name].image, epicPlaylistImages[name], name);
    assert.equal(byName[name].special_border, "HighStakes", name);
  }
  for (const entry of section.playlist_info.playlists) {
    assert.ok(entry.image, entry.playlist_name);
    assert.ok(page._images_.includes(entry.image), `${entry.playlist_name} precached`);
    assert.equal(entry.description, undefined, "the tile keeps the playlist's own text");
  }
  // A host's own picture there too; builds before 5.40 get no section.
  const custom = playlistInformationFor(v540, { Playlist_Bling_Squads: "https://example.com/getaway.png" });
  assert.equal(custom.playlist_info.playlists.find((entry) => entry.playlist_name === "Playlist_Bling_Squads").image, "https://example.com/getaway.png");
  for (const build of [v530, v40, v36, undefined]) assert.equal(playlistInformationFor(build), undefined, String(build));
});

test("the content page route serves 5.40 its playlistinformation (#321)", async () => {
  const backend = await startBackend();
  try {
    const page = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/content/api/pages/fortnite-game",
      headers: { "User-Agent": `Fortnite/++Fortnite+Release-5.40-CL-${v540} Windows/10.0.19045.1.768.64bit` } });
    assert.equal(page.status, 200);
    assert.equal(page.body.playlistimages, undefined);
    const getaway = page.body.playlistinformation.playlist_info.playlists.find((entry) => entry.playlist_name === "Playlist_Bling_Squads");
    assert.equal(getaway.image, `http://127.0.0.1:${backend.port}${epicPlaylistImages.Playlist_Bling_Squads}`);
    assert.equal(getaway.special_border, "HighStakes");
    const score = (await pageFor(backend.port, v530)).body.playlistimages.playlistimages.images.find((entry) => entry.playlistname === "Playlist_Score_Solo");
    assert.equal(score.image, `http://127.0.0.1:${backend.port}${epicPlaylistImages.Playlist_Score_Solo}`);
  } finally {
    backend.close();
  }
});

// Core-Backend #348: 6.20's Fortnitemares Solo, Duos and Squads had no tile; Epic's later page names one for each, on its CDN.
test("6.20's and 6.21's Fortnitemares modes have Epic's tiles in playlistinformation (#348)", () => {
  const cdn = "/content/api/playlist-images/";
  assert.equal(epicPlaylistImages.Playlist_Deimos_Solo, `${cdn}BR06_Fortnitemares_In-GamePlaylist_1024x512_-Solo-1024x512-7e7fe76e48beb3a06da0592cb26e412265986e4d.jpg`);
  assert.equal(epicPlaylistImages.Playlist_Deimos_Duo, `${cdn}BR06_Fortnitemares_In-GamePlaylist_1024x512_Duos-1024x512-1eadb7cfab62c9eb5c90c65577c676d5d0bb15c2.jpg`);
  assert.equal(epicPlaylistImages.Playlist_Deimos_Squad, `${cdn}BR06_Fortnitemares_In-GamePlaylist_1024x512_Squads-1024x512-783a0812f6acf1f5931c8015e6ad13c0b76c5a9c.jpg`);
  for (const build of ["4497486", "4526925"]) {
    const entries = playlistInformationFor(build).playlist_info.playlists;
    for (const name of ["Playlist_Deimos_Solo", "Playlist_Deimos_Duo", "Playlist_Deimos_Squad"]) {
      assert.deepEqual(entries.find((entry) => entry.playlist_name === name), { image: epicPlaylistImages[name], playlist_name: name, special_border: "None", _type: "FortPlaylistInfo" }, `${build} ${name}`);
    }
    assert.equal(entries.some((entry) => entry.playlist_name === "Playlist_Deimos_SoloShow"), false, "the tournament playlists have none");
  }
});

test("#354: Seasons 4 to 7 serve Epic's own default-mode tiles, BR_LobbyTileArt, the only ones Epic's pages named for them; 3.6 reads none", () => {
  const tile = (mode) => new RegExp(`/BR_LobbyTileArt_${mode}-512x512-[0-9a-f]{40}\.png$`);
  for (const build of [v40, v530]) {
    const byName = Object.fromEntries(playlistImagesFor(build).playlistimages.images.map((entry) => [entry.playlistname, entry.image]));
    assert.match(byName.Playlist_DefaultSolo, tile("Solo"), build);
    assert.match(byName.Playlist_DefaultDuo, tile("Duo"), build);
    assert.match(byName.Playlist_DefaultSquad, tile("Squad"), build);
  }
  // Season 7 (7.00) too: no Season 7 default-mode tile exists anywhere (src/services/content/playlistimages.js).
  for (const build of [v540, "4402180", "4526925", "4573279", "4629139"]) {
    const byName = Object.fromEntries(playlistInformationFor(build).playlist_info.playlists.map((entry) => [entry.playlist_name, entry.image]));
    assert.match(byName.Playlist_DefaultSolo, tile("Solo"), build);
    assert.match(byName.Playlist_DefaultDuo, tile("Duo"), build);
    assert.match(byName.Playlist_DefaultSquad, tile("Squad"), build);
  }
  assert.equal(playlistImagesFor(v36), undefined);
  assert.equal(playlistInformationFor(v36), undefined);
});

// Every build from 4.0 to 7.40 and every playlist it serves (the default modes and the LTMs events/ltms.js gives that build):
// the tile Epic's pages gave it, by its file on Epic's CDN (playlistimages.js), and nothing else on the page. The playlists
// Epic made no mode select tile for get no entry, so their tile keeps the blueprint's default picture. Each is served from the
// backend's own copy, under the file's name (PongooDev/CoreV2#1017).
const epicTile = (file) => `/content/api/playlist-images/${file.split("/").pop()}`;
const tileFiles = [
  [["Playlist_DefaultSolo"], "playlisttiles/BR_LobbyTileArt_Solo-512x512-24446ea2a54612c5604ecf0e30475b4dec81c3bc.png"],
  [["Playlist_DefaultDuo"], "playlisttiles/BR_LobbyTileArt_Duo-512x512-5dea8dfae97bddcd4e204dd47bfb245d3f68fc7b.png"],
  [["Playlist_DefaultSquad"], "playlisttiles/BR_LobbyTileArt_Squad-512x512-5225ec6ca3265611957834c2c549754fe1778449.png"],
  [["Playlist_50v50"], "playlisttiles/LTM_50v50-1024x512-788bf1a67426f54307c4296123ac2d3ff8cc0d6c.png"],
  [["Playlist_5x20"], "playlisttiles/BR04_LTM_5x20-1024x512-451b402db5751c25a1e7616930c5ae37d8b20710.png"],
  [["Playlist_Blitz_Squad", "Playlist_Blitz_Solo", "Playlist_Blitz_Duos"], "playlisttiles/BR04_LTM_Blitz-1024x512-98c63417095442c210177ee9b5f3463d0003cd5a.png"],
  [["Playlist_SolidGold_Squads", "Playlist_SolidGold_Solo", "Playlist_SolidGold_Duos", "Playlist_50v50SAU"],
    "playlisttiles/BR04_LTM_SolidGold-1024x512-36e202c36d3ef3bd151a97c060401d33ac6f549a.png"],
  [["Playlist_Snipers_Solo", "Playlist_Snipers_Duos", "Playlist_Snipers"], "playlisttiles/BR04_LTM_SniperShootout-1024x512-bcaf8004961e4e374d0603813f840f4b575d230b.jpg"],
  [["Playlist_HighExplosives_Solo", "Playlist_HighExplosives_Squads"], "playlistinformation/BR_LTM_HighExplosives-1024x512-4afc4219531db710e56f3b038e7cd84ca2be7675.jpg"],
  [["Playlist_Carmine"], "playlisttiles/BR04_LTM_Gauntlet-1024x512-a0dca279534a121957275bcdb0b42042d8a010fd.png"],
  [["Playlist_Comp_Solo"], "playlisttiles/BR04_LTM_SoloShowdown-1024x512-0f522b0881adebfe241c6527f03c9140f70b88a7.png"],
  [["Playlist_Close_Squad", "Playlist_Close_Solo", "Playlist_Close_Duos"], "playlisttiles/BR04_LTM_CloseEncounters-1024x512-e617b7603adb59353ba81ed392174859c0c6807b.jpg"],
  [["Playlist_Playground"], "playlisttiles/BR_LTM-Tile_Playground-1024x512-53db8a4b5fb41251af279eaf923bc00ecbc17792.jpg"],
  [["Playlist_Final_20", "Playlist_Final_12"], "playlisttiles/LTM_Tile_FinalFight-1024x576-5af82788940faeef422ad204aaa241e36e7c9c56.jpg"],
  [["Playlist_FlyExplosives_Squads", "Playlist_FlyExplosives_Solo", "Playlist_FlyExplosives_Duos"],
    "playlisttiles/BR05_LTM_FlyExplosives-1024x512-6283e3392b3aa44794dac64423b22606f8773503.png"],
  [["Playlist_Steady_Solo", "Playlist_Steady_Duos", "Playlist_Steady_Squads"],
    "playlisttiles/BR05_LobbyTile_LTM-Steady-Storm-1024x512-f38e603ed9c80b6210a25c4737d3d8b675b8d28e.jpg"],
  [["Playlist_Soaring_50s", "Playlist_Soaring_Solo", "Playlist_Soaring_Duos", "Playlist_Soaring_Squads"],
    "playlisttiles/BR05_LTM_Soaring50s-1024x512-80762dcc260cc959c11dac2ca2f6ae176eb63ef3.jpg"],
  [["Playlist_Score_Solo", "Playlist_Score_Duos", "Playlist_Score_Squads"],
    "playlisttiles/BR05_LobbyTile_LTM_ScoreRoyale-1024x512-b608aaf7840cdf6b7a702c5cbe1848a2247516d6.jpg"],
  [["Playlist_Bling_Squads", "Playlist_Bling_Duos", "Playlist_Bling_Solo"], "playlistinformation/08BR_HighStakes_ModeTile-1024x512-741e576e8ae2e30c256ff3508011760ace890711.jpg"],
  [["Playlist_Disco", "Playlist_Disco_32", "Playlist_Disco_40", "Playlist_Disco_Alt", "Playlist_Disco_40_Alt", "Playlist_Disco_32_Alt"],
    "playlistinformation/BR06_LobbyTile_LTM_DiscoDomination-1024x512-c79f07de78d8283656fcf4d1ee757f880911d775.jpg"],
  [["Playlist_Deimos_Solo"], "playlistinformation/BR06_Fortnitemares_In-GamePlaylist_1024x512_-Solo-1024x512-7e7fe76e48beb3a06da0592cb26e412265986e4d.jpg"],
  [["Playlist_Deimos_Duo"], "playlistinformation/BR06_Fortnitemares_In-GamePlaylist_1024x512_Duos-1024x512-1eadb7cfab62c9eb5c90c65577c676d5d0bb15c2.jpg"],
  [["Playlist_Deimos_Squad"], "playlistinformation/BR06_Fortnitemares_In-GamePlaylist_1024x512_Squads-1024x512-783a0812f6acf1f5931c8015e6ad13c0b76c5a9c.jpg"],
  [["Playlist_Deimos_50"], "playlistinformation/BR06_In-GamePlaylist_TeamTerror-1024x512-310430bdaf1b1dd0ecb4d3b180bb6409b7ff6e27.jpg"],
  [["Playlist_Barrier", "Playlist_Barrier_12"], "playlistinformation/BR06_LobbyTile_FoodFight-1024x512-5e1540a0a2ba0a1f663d32c60cfec3a360278672.png"],
  [["Playlist_WW_Solo", "Playlist_WW_Duos", "Playlist_WW_Squads"], "playlistinformation/BR06_ModeTile_LTM_WildWest-1024x512-f67d9d1dd2ca0b290c92b1380240429f0f257a10.jpg"],
  [["Playlist_Respawn_24"], "playlistinformation/BR06_ModeTile_TDM-1024x512-878ba9f92deb153ec85f2bcbce925e185344290e.jpg"],
  [["Playlist_Classic_Solo", "Playlist_Classic_Duos", "Playlist_Classic_Squads", "Playlist_Unvaulted_Squads"], "playlistinformation/BR_LTM_Unvaulted-1024x512-d3cbe3c4a756190279af4ce98773d6599f7aab4f.jpg"],
  [["Playlist_Vamp_Solo", "Playlist_Vamp_Duo", "Playlist_Vamp_Squad"], "playlistinformation/BR_LTM_Siphon-1024x512-66cb27084be50387682989b50a01dbc9e42f5a5d.jpg"],
  [["Playlist_33"], "playlistinformation/BR07_14-DoF_Social-1024x512-5fa7dd4752d1f0cc1a101f09cb170d0f5b2a31cf.jpg"],
  [["Playlist_Hard_Squads"], "playlistinformation/BR_LTM_Barebones-1024x512-4a29337febb04e9043d57c9e61afe849f8a9e9c7.jpg"],
  [["Playlist_Slide_Solo", "Playlist_Slide_Duos"], "playlistinformation/BR_LTM_Slide-1024x512-189625349e80dc81e225691aa952ffd280996058.jpg"],
  [["Playlist_Ground_Squads"], "playlistinformation/BR_LTM_GroundGame-1024x512-37a4d1d335b4c9427bdc672db0f335f4df813874.jpg"],
  [["Playlist_Sneaky_Solo"], "playlistinformation/BR_LTM_SneakySilencers-1024x512-1669e2eeddca63b61e9b94cc19c3ec502fd33f29.jpg"],
  [["Playlist_Low_Squads"], "playlistinformation/BR_LTM_OneShot-1024x512-9914c2c88b21f72f9628681e0cbcd20bb7311a3f.jpg"],
  [["Playlist_50v50HE"], "playlistinformation/BR_LTM_HighExplosives50s-1024x512-3a8d44af3c2718b5aaaaebbd4627258a657bf0bf.jpg"],
  [["Playlist_Close_50"], "playlistinformation/BR_LTM_CloseEncounters50s-1024x512-03dcc058e1bec3e853b3ee20594128805223b5a3.jpg"],
  [["Playlist_Barrier_16"], "playlistinformation/BR_LTM_FoodFight16-1024x512-309538a1b961b5ab0c22417ab34170cc302bbab8.jpg"],
  [["Playlist_Deimos_Solo_Winter"], "playlistinformation/BR07_ModeTile_WinterDeimos_Solo-1024x512-5c759fe60ec85988f35c729b5fb6a7993d8dbb58.jpg"],
  [["Playlist_Deimos_Duo_Winter"], "playlistinformation/BR07_ModeTile_WinterDeimos_Duos_-1024x512-84315aac8d1fcfb840deba46c4dafda8e9005b2a.jpg"],
  [["Playlist_Deimos_Squad_Winter"], "playlistinformation/BR07_ModeTile_WinterDeimos_Squads-1024x512-cf4323aa9c2cfd027484cf4da14544128e3d4c7e.jpg"],
  [["Playlist_Love_Solo", "Playlist_Love_Duos", "Playlist_Love_Squads"], "playlistinformation/BR07_ModeTile_LTM_LoveShot_v2-1024x512-cd7b917157be2472bebc3db3b125e9b20174c748.jpg"],
  [["Playlist_Sword_Solo", "Playlist_Sword_Duos", "Playlist_Sword_Squads"],
    "playlistinformation/BR07_ModeTile_LTM_InfinityBlade_v2-1024x512-475608c25c288f7d5c884eeebc47fb565f6f5803.jpg"],
  [["Playlist_Toss_Solo", "Playlist_Toss_Duos", "Playlist_Toss_Squads"], "playlistinformation/BR07_ModeTile_LTM_CatchSquads-1024x512-7289222d56b08ef8de20c7187af2670496dca3df.jpg"],
  [["Playlist_Hover", "Playlist_Hover_64", "Playlist_Hover_48"],
    "playlistinformation/BR07_ModeTile_LTM_Drifting50s_Powder-1024x512-5fb24cfd4d83e4cd3a3589b126313beba9cc69a7.jpg"],
  [["Playlist_PlaygroundV2"], "playlistinformation/CM_LobbyTileArt-1024x512-fbcd48db36552ccb1ab4021b722ea29d515377cc.jpg"],
  [["Playlist_Omaha"], "playlistinformation/BR07_ModeTile_NFL_TeamRumble-1024x512-6facfc07214965dc2211d703904607a30c68d08a.jpg"],
  [["Playlist_Fill_Solo", "Playlist_Fill_Duos", "Playlist_Fill_Squads"],
    "playlistinformation/08BR_LTM_FloorIsLava_ModeTile-1024x512-f1af4cd98c7ff0ce4058f4e3b65a853641d0a35e.jpg"],
  [["Playlist_Green_Squad"], "playlistinformation/08BR_LTM_SolidGreen_ModeTile_Squads-1024x512-f0d931472907d54ffaa52ef81f78bf9d5fcfaa2d.jpg"],
  // 8.40's (#422).
  [["Playlist_Goose_Duos"], "playlistinformation/08BR_AirRoyale_Mode-Tile-1024x512-e071f542b7e0ce2cfc34c208e14604815b76439c.jpg"],
  [["Playlist_Barrier_16_B_Lava"], "playlistinformation/EN_08BR_DeepFried_Mode_Tile-1024x512-227979fa27053f858066a1a47d68b55f792fded1.jpg"],
  // 8.50's Endgame, the page's Playlist_Ashton_Sm tile for its three playlists.
  [["Playlist_Ashton_Sm", "Playlist_Ashton_Md", "Playlist_Ashton_Lg"],
    "playlistinformation/08BR_LTM_Endgame_InGame_Mode-Tile-1024x512-03bb0dc121ae8b2dcd27b8b386670737093d0c83.jpg"],
  // 9.01's Wick's Bounty.
  [["Playlist_Wax_Solo", "Playlist_Wax_Duos", "Playlist_Wax_Squads"],
    "playlistinformation/09BR_Social_LTM_WicksBounty_Announce_PlaylistTile-1024x512-df3870c355530a7591c7a3fa453c15686c862989.jpg"],
  // 9.00's Trios: Season 9's launch tile (#478).
  [["Playlist_Trios"], "playlistinformation/09BR_Launch_ModeTiles_Trios-1024x512-1d977d43edfe2a68cb8e5856fbabb4e3487e4724.jpg"],
  // 9.21's Horde Rush (#446).
  [["Playlist_Mash_Squads"], "playlistinformation/09BR_LTM_HordeRush_Mode_Tile-1024x512-a844840eb58db868b6abfbe18fc8a8f483e18c60.jpg"],
  // 9.30's 14 Days of Summer (#453); Rumble's Playlist_Respawn_Squads the page's BR06_ModeTile_TDM.
  [["Playlist_Bison_Respawn"], "playlistinformation/14DaysofSummer/09BR_14DoS_LTM_WaterBalloons_ModeTile-1024x512-ea418e1a4fb6ce21d5f01f2ac18ae60e41e9ef74.jpg"],
  [["Playlist_Tag_Squads", "Playlist_Tag_Solo"], "playlistinformation/14DaysofSummer/09BR_14DoS_LTM_Tag_ModeTile-1024x512-d4471981ccdc8d9f444d1f416b3f4458612da006.jpg"],
  [["Playlist_Care_Duos"], "playlistinformation/14DaysofSummer/09BR_14DoS_LTM_BuilttoLast_ModeTile-1024x512-cf95f4701f41c608ae8590fe588a5a0ea25ed68a.jpg"],
  [["Playlist_Respawn_20_Sif"], "playlistinformation/14DaysofSummer/09BR_14DoS_LTM_SiphonRumble_ModeTile-1024x512-02ad3c97e4cdc7172f6ea59140b89b004f95886a.jpg"],
  [["Playlist_Paradise_Squads"], "playlistinformation/14DaysofSummer/09BR_14DoS_LTM_BuildersParadise_ModeTile-1024x512-730a5ffe51c8f0420b91529d1fc05e081aa2071c.jpg"],
  [["Playlist_Swap_Squads_Respawn"], "playlistinformation/14DaysofSummer/09BR_14DoS_LTM_LoadoutSwap_ModeTile-1024x512-f73c146f8ccc7998aab14f8c1957f0ad01faa933.jpg"],
  [["Playlist_Beagles_Duos"], "playlistinformation/14DaysofSummer/09BR_14DoS_LTM_DeaglesandHeadshots_ModeTile-1024x512-4d969f5a9126ba71b7ee77088fd22df5b4c7caba.jpg"],
  [["Playlist_Heavy_Squads"], "playlistinformation/14DaysofSummer/09BR_14DoS_LTM_HeavyMetal_ModeTile-1024x512-4db8223707fb313220eef577dafde5c14106e49d.jpg"],
  [["Playlist_Pow_Solo"], "playlistinformation/14DaysofSummer/09BR_14DoS_LTM_PowerUp_ModeTile-1024x512-7e1824071133f9eac4ca44c701605923893c85bf.jpg"],
  [["Playlist_Strategic_Squads"], "playlistinformation/14DaysofSummer/09BR_14DoS_LTM_StrategicStructures_ModeTile-1024x512-4f6f448375284fef60fe2a2c15f292115ebec558.jpg"],
  [["Playlist_Respawn_20_Lava"], "playlistinformation/14DaysofSummer/09BR_14DoS_LTM_LavaRumble_ModeTile-1024x512-29cc6ad680519d8f792bf1fa4053cf9191f84b6e.jpg"],
  [["Playlist_Behind_Duos"], "playlistinformation/14DaysofSummer/09BR_14DoS_LTM_LeaveNoneBehind_ModeTile-1024x512-bfe65d02a5d42577d22c133d25ad9c9fb62a35a0.jpg"],
  [["Playlist_Race"], "playlistinformation/14DaysofSummer/09BR_14DoS_LTM_Surfin_ModeTile-1024x512-ebff23e30b121cfe3eecf173949c055325522090.jpg"],
  [["Playlist_Tank_Squads"], "playlistinformation/14DaysofSummer/09BR_14DoS_LTM_TankBattle_ModeTile-1024x512-48554aae511d9c5a7ac1a5d4fd54e0f5a37bd66d.jpg"],
  [["Playlist_Respawn_Squads"], "playlistinformation/BR06_ModeTile_TDM-1024x512-878ba9f92deb153ec85f2bcbce925e185344290e.jpg"],
  // 10.40's The End (Playlist_Music_High, Epic's page on the event's day) and The Combine.
  [["Playlist_Music_High"], "playlistinformation/v94/MechVisitor_NOREFLECTION_Screenshot-3840x2160-4262b71f448f82a8d4b2aaeb9458f81c34a5715c.png"],
  [["Playlist_Crucible_Solo"], "playlistinformation/v94/10BR_TheCombine_ModeTile-1024x512-3aa8ebdfe1df7d9995e824a781eacdb954ee9615.jpg"],
  // 10.20's guided tutorial (Epic's pages of 13 October and 7 December 2019).
  [["Playlist_Tutorial_1"], "playlistinformation/v94/FORT_Tile_Tutorial-1024x512-72a618fa185a0bbc26ab6a290bc0a45cf460c576.png"],
  // 11.10's Storm King and Gun Fright (Epic's page of 7 December 2019).
  [["Playlist_DADBRO_Squads"], "playlistinformation/v94/11BR_LTM_ModeTile-1024x512-aae4d5b5eb1ea4eeb31f852c8b98516681bfe769.jpg"],
  [["Playlist_Creative_Hyena_G"], "playlistinformation/v94/11BR_2v2_GunFright_LTM-1024x512-f3b0f0157e8652a23db8abc23814d97893179e20.jpg"],
  // 11.31's Battle Lab (#1017).
  [["Playlist_BattleLab"], "playlistinformation/v94/11BR_BattleLabs_PlaylistTile-(2)-1024x512-ca5f4e84a2941264f787239caa5458d0eabd39e3.jpg"]
];
const tileOf = Object.fromEntries(tileFiles.flatMap(([names, file]) => names.map((name) => [name, epicTile(file)])));
// 7.10 on: the 14 Days of Fortnite's own tiles for two playlists the earlier pages show with another.
const tileFrom710Of = {
  Playlist_Disco_32_Alt: epicTile("playlistinformation/BR_LTM_HolidayDisco-1024x512-684bd4b41613e59d895a477389515a8b4878da6a.jpg"),
  Playlist_WW_Squads: epicTile("playlistinformation/BR_LTM_WildWest-1024x512-42779242a5a73d654332d9d0afe0983f9d8401d0.jpg")
};
// Season X's default-mode tiles from 10.00 (CL-7658179) on.
const tileFrom1000Of = { Playlist_DefaultSolo: "10BR_Launch_ModeTiles_Solo", Playlist_DefaultDuo: "10BR_Launch_ModeTiles_Duos", Playlist_DefaultSquad: "10BR_Launch_ModeTiles_Squad" };
// Chapter 2 Season 1's from 11.00 (CL-9562734, both CLs): the page of 7 December 2019 (the only capture after the season began).
const tileFrom1100Of = { Playlist_DefaultSolo: "11BR_Launch_ModeTiles_Solo", Playlist_DefaultDuo: "11BR_Launch_ModeTiles_Duos", Playlist_DefaultSquad: "11BR_Launch_ModeTiles_Squad" };
// Season 9's launch Solo tile from 9.00 (CL-6337466) to 9.41 (#478).
// Season 8's default-mode tiles from 8.00 (CL-5203069) to 8.51 (#531, MarvelcoCode/Playlist-fn-images Season8).
const tileSeason8Of = { Playlist_DefaultSolo: "Season8_Solo-512x512-c7c9951dbfdbc8989e72909b9c99275629189752.png",
  Playlist_DefaultDuo: "Season8_Duos-512x512-17c41e014e886327640544e36882342fc1d5bec4.png",
  Playlist_DefaultSquad: "Season8_Squads-512x512-4d7584836e4acbb1c47501e7ae3480947a565b45.png" };
const season9SoloTile = epicTile("playlistinformation/09BR_Launch_ModeTiles_Solo-1024x512-c1a38086e8c8f154d656da1f2c779f68c6191c5e.jpg");
// Chapter 2 Season 2's page from 12.00 (CL-11556442) on: its default modes, Trios, Season 11's reruns and the featured Creative islands.
const tileFrom1200Of = new Set(["Playlist_DefaultSolo", "Playlist_DefaultDuo", "Playlist_DefaultSquad", "Playlist_Trios", "Playlist_Blitz_Solo",
  "Playlist_Blitz_Duos", "Playlist_Blitz_Squad", "Playlist_Close_Solo", "Playlist_Close_Duos", "Playlist_Close_Squad", "Playlist_SolidGold_Solo",
  "Playlist_SolidGold_Duos", "Playlist_SolidGold_Squads", "Playlist_50v50SAU", "Playlist_Vamp_Duo", "Playlist_Vamp_Squad", "Playlist_Toss_Solo",
  "Playlist_Slide_Duos", "Playlist_Low_Duos", "Playlist_Omaha", "Playlist_WW_Solo", "Playlist_Gungame_Reverse", "Playlist_Creative_BeachAssault",
  "Playlist_Creative_KaleTofu", "Playlist_Creative_PuppyHugs", "Playlist_Creative_Vigilante", "Playlist_Creative_Squad_Battle_16_A",
  "Playlist_Creative_Squad_Battle_16_B", "Playlist_Creative_Squad_Battle_32_A", "Playlist_Creative_ZebraWallet_A", "Playlist_Creative_ZebraWallet_D",
  "Playlist_Creative_ZebraWallet_DH", "Playlist_Creative_ZebraWallet_V", "Playlist_Creative_ZebraWallet_Random", "Playlist_Creative_ZebraWallet_Random2",
  "Playlist_Rumble_Op", "Playlist_Cobalt_Squads_P_Respawn", "Playlist_Cobalt_Duos_P_Respawn"]);
// 10.00 on (#591): the tile 12.00's page gives the same playlist, or the same Creative island in another size.
const tileOfLaterPage = { Playlist_Gungame_Reverse: "09BR_14DoS_LTM_GunGame", Playlist_Low_Duos: "11BR_In-Game_LTM_OneShot",
  Playlist_Creative_BeachAssault: "EN_CM09_BeachAssault", Playlist_Creative_KaleTofu: "10CM_LTM_KnockTown", Playlist_Creative_Vigilante: "09BR_LTM_DowntownDrop",
  Playlist_Creative_PuppyHugs: "09CM_In-Game_PropHunt", Playlist_Creative_PuppyHugs_40: "09CM_In-Game_PropHunt",
  Playlist_Creative_Squad_Battle_16_A: "09CM_WorldCup_FeatIsland_JunkyardJuke", Playlist_Creative_Squad_Battle_32_A: "09CM_WorldCup_FeatIsland_SkyStation",
  Playlist_Creative_Squad_Battle_16_B: "09CM_WorldCup_FeatIsland_WorldRun", Playlist_Creative_Squad_Battle_32_B: "09CM_WorldCup_FeatIsland_WorldRun",
  Playlist_Creative_Squad_Battle_8_B: "09CM_WorldCup_FeatIsland_WorldRun",
  Playlist_Creative_ZebraWallet_A: "10BR_ZoneWars_In-Game_ModeTile-", Playlist_Creative_ZebraWallet_A2: "10BR_ZoneWars_In-Game_ModeTile-",
  Playlist_Creative_ZebraWallet_D: "10BR_ZoneWars_In-Game_ModeTile_Blue", Playlist_Creative_ZebraWallet_D2: "10BR_ZoneWars_In-Game_ModeTile_Blue",
  Playlist_Creative_ZebraWallet_DH: "10BR_ZoneWars_In-Game_ModeTile_Blue", Playlist_Creative_ZebraWallet_DH2: "10BR_ZoneWars_In-Game_ModeTile_Blue",
  Playlist_Creative_ZebraWallet_V: "10BR_ZoneWars_In-Game_ModeTile_Black", Playlist_Creative_ZebraWallet_V2: "10BR_ZoneWars_In-Game_ModeTile_Black",
  Playlist_Creative_ZebraWallet_Random: "10BR_ZoneWars_In-Game_ModeTile_Blue", Playlist_Creative_ZebraWallet_Random2: "10BR_ZoneWars_In-Game_ModeTile_Red" };
const laterPageTileOf = (name, build) => (Number(build) >= 7658179 && tileOfLaterPage[name] ? epicPlaylistImageOf(name, build) : undefined);
// 12.41's page names Astronomical's tile for every Music playlist (Core-Backend #569).
const tileFrom1241Of = (name, build) => Number(build) >= 12905909 && /^Playlist_Music_(Highest|Higher|High|Med|Low|Lowest)$/.test(name);
// 12.50's page: Party Royale's and Operation: Payload's tiles.
const tileFrom1250Of = (name, build) => (Number(build) >= 13137020 ? {
  Playlist_Papaya: "/content/api/playlist-images/EN_12PR_In-Game_Launch_ModeTile-1024x512-13cf734f07363d61f6fec3a2f5486a3550035c32.jpg",
  Playlist_Uranium_P: "/content/api/playlist-images/12BR_Payload_PlaylistTile_1024x512-1024x512-93cd224901b5d4d6585ed1170c700be4b4d2a5cf.png"
}[name] : undefined);
// 12.60's page: Operation: Infiltration's tile (12.50's own Playlist_Infiltration is Operation: Grotto, with none).
const tileFrom1260Of = (name, build) => (Number(build) >= 13315662 && name === "Playlist_Infiltration"
  ? "/content/api/playlist-images/12BR_Infiltration_PlaylistTile-1024x512-795e414e6a7e6b050d19c3ef3f226ae0ece00875.jpg" : undefined);
// 12.61's page: The Device's tile.
const tileFrom1261Of = (name, build) => (Number(build) >= 13498980 && name === "Playlist_Fritter_40"
  ? "/content/api/playlist-images/12BR_In-Game_Fritter_PlaylistTile_ModeTile-2-1024x512-7018ebb7618041fdd21160e03e150f92cd8226dc.jpg" : undefined);
// 13.00's page: Season 13's launch tiles and the Summer Splash One Shot tile.
const tileFrom1300Of = (name, build) => (Number(build) >= 13649278 && ["Playlist_DefaultSolo", "Playlist_DefaultDuo", "Playlist_DefaultSquad", "Playlist_Trios",
  "Playlist_Low_Solo", "Playlist_Low_Duos", "Playlist_Low_Squads"].includes(name) ? epicPlaylistImageOf(name, build) : undefined);
// 13.20: Unvaulted's Duos (Epic's page of 15 July 2020), and Close Encounters' Squads by their new name.
const tileFrom1320Of = (name, build) => (Number(build) >= 13777676 && ["Playlist_Unvaulted_Duos", "Playlist_Close_Squads"].includes(name)
  ? epicPlaylistImageOf(name, build) : undefined);
// 13.30: Payback!'s Duos, with its Squads' tile.
const tileFrom1330Of = (name, build) => (Number(build) >= 13884634 && name === "Playlist_RespawnPB_Duos" ? epicPlaylistImageOf(name, build) : undefined);
// 13.40: its new modes' (Epic's page of 16 October 2020).
const tileFrom1340Of = (name, build) => (Number(build) >= 14113327 && /^Playlist_(Mira|Antares|Tank|Titanium|Polaris|Nitrogen(12|14)?)_/.test(name) ? epicPlaylistImageOf(name, build) : undefined);
// 14.00: Season 14's launch tiles.
const tileFrom1400Of = (name, build) => (Number(build) >= 14211474 && ["Playlist_DefaultSolo", "Playlist_DefaultDuo", "Playlist_DefaultSquad", "Playlist_Trios"].includes(name)
  ? epicPlaylistImageOf(name, build) : undefined);
// 14.10: the Marvel modes' and Team Rumble's (Epic's page of 16 October 2020).
const tileFrom1410Of = (name, build) => (Number(build) >= 14312695 && /^Playlist_(Cobalt_HT_|Hightower|Respawn_24$)/.test(name) ? epicPlaylistImageOf(name, build) : undefined);
// 14.20: Marvel Takeover's (the same page), and Team Rumble's variants'.
const tileFrom1420Of = (name, build) => (Number(build) >= 14354056 && /^Playlist_(HighTower_Hydro|Respawn_24_)/.test(name) ? epicPlaylistImageOf(name, build) : undefined);
// 14.30: Rally Royale's (the same page), and Takeover's.
const tileFrom1430Of = (name, build) => (Number(build) >= 14456520 && /^Playlist_(Argon_|Hydrogen)/.test(name) ? epicPlaylistImageOf(name, build) : undefined);
// 14.40: Fortnitemares: Midas' Revenge's.
const tileFrom1440Of = (name, build) => (Number(build) >= 14550713 && /^Playlist_ArsenicCore_/.test(name) ? epicPlaylistImageOf(name, build) : undefined);
const expectedTile = (name, build) => tileFrom1440Of(name, build) ?? tileFrom1430Of(name, build) ?? tileFrom1420Of(name, build) ?? tileFrom1410Of(name, build) ?? tileFrom1400Of(name, build) ?? tileFrom1340Of(name, build) ?? tileFrom1330Of(name, build) ?? tileFrom1320Of(name, build) ?? tileFrom1300Of(name, build) ?? tileFrom1261Of(name, build) ?? tileFrom1260Of(name, build) ?? tileFrom1250Of(name, build) ?? (tileFrom1241Of(name, build)
  ? "/content/api/playlist-images/12BR_Cyclone_Astronomical_PlaylistTile_Main-1024x512-ab95f8d30d0742ba1759403320a08e4ea6f0faa0.jpg" : undefined)
  ?? (Number(build) >= 11556442 && tileFrom1200Of.has(name) ? epicPlaylistImageOf(name, build) : undefined)
  ?? (Number(build) >= 9562734 && tileFrom1100Of[name] ? epicPlaylistImageOf(name, build) : undefined)
  ?? (Number(build) >= 7658179 && tileFrom1000Of[name] ? epicPlaylistImageOf(name, build) : undefined)
  ?? laterPageTileOf(name, build)
  ?? (Number(build) >= 6337466 && name === "Playlist_DefaultSolo" ? season9SoloTile : undefined)
  ?? (Number(build) >= 5203069 && Number(build) < 6337466 && tileSeason8Of[name] ? `/content/api/playlist-images/${tileSeason8Of[name]}` : undefined)
  ?? (Number(build) >= 4667333 ? tileFrom710Of[name] : undefined) ?? tileOf[name];
// No tile of Epic's: Sky Supply and Impact never ran, 6.10's glider redeploy defaults no page names, the tournaments' playlists
// take their tile from tournamentinformation, and 7.30's Party at Pleasant Park's only tile on Epic's pages is a later event's.
const noEpicTile = ["Playlist_SkySupply", "Playlist_SkySupply_Duos", "Playlist_SkySupply_Squads", "Playlist_Impact_Solo", "Playlist_Impact_Duos",
  "Playlist_Impact_Squads", "Playlist_GRD_Solo", "Playlist_GRD_Duos", "Playlist_GRD_Squads", "Playlist_Showdown_Solo", "Playlist_Showdown_Duos",
  "Playlist_Showdown_Squads", "Playlist_ShowdownAlt_Solo", "Playlist_ShowdownAlt_Duos", "Playlist_ShowdownAlt_Squads", "Playlist_Deimos_SoloShow",
  "Playlist_Deimos_DuoShow", "Playlist_Deimos_SquadShow", "Playlist_Deimos_Solo_WinterShow", "Playlist_Deimos_Duo_WinterShow",
  "Playlist_Deimos_Squad_WinterShow", "Playlist_Music_Highest", "Playlist_Gungame_Reverse",
  // Season 8's tournaments' (#421): their tiles are tournamentinformation's.
  "Playlist_ShowdownTournament_Solo", "Playlist_ShowdownTournament_Duos", "Playlist_ShowdownTournament_Squads",
  // Season X's tournaments' Trios (#465): its tiles are tournamentinformation's too.
  "Playlist_ShowdownTournament_Trios",
  // 10.00's Arena Trios: no tile of Epic's recorded.
  "Playlist_ShowdownAlt_Trios",
  // One Shot's Duos: from 10.00 on only (tileOfLaterPage).
  "Playlist_Low_Duos",
  // 14.50's Lachlan's Pickaxe Frenzy was a cup: no lobby tile of Epic's recorded.
  "Playlist_Nickel_Trios"];
test("Season 9 (9.00 to 9.41) shows Epic's launch Solo and Trios tiles; Duos and Squads keep BR_LobbyTileArt; 8.51 and 10.00 as before (#478)", () => {
  for (const build of ["6337466", "6922310", "7609292"]) {
    assert.equal(epicPlaylistImageOf("Playlist_DefaultSolo", build), season9SoloTile, build);
    assert.match(epicPlaylistImageOf("Playlist_Trios", build), /\/09BR_Launch_ModeTiles_Trios-1024x512-1d977d43edfe2a68cb8e5856fbabb4e3487e4724\.jpg$/, build);
    assert.match(epicPlaylistImageOf("Playlist_DefaultDuo", build), /BR_LobbyTileArt_Duo/, build);
    assert.match(epicPlaylistImageOf("Playlist_DefaultSquad", build), /BR_LobbyTileArt_Squad/, build);
    const byName = new Map(playlistInformationFor(build).playlist_info.playlists.map((entry) => [entry.playlist_name, entry.image]));
    assert.equal(byName.get("Playlist_DefaultSolo"), season9SoloTile, `${build} page`);
  }
  assert.match(epicPlaylistImageOf("Playlist_DefaultSolo", "6165369"), /Season8_Solo/, "8.51 keeps Season 8's");
  assert.match(epicPlaylistImageOf("Playlist_DefaultSolo", "7658179"), /10BR_Launch_ModeTiles_Solo/, "10.00 has Season X's");
});

test("Season 8 (8.00 to 8.51) shows its own Solo, Duos and Squads tiles; Arena keeps the default; 7.40 and 9.x unchanged (Core-Backend #531)", () => {
  for (const build of ["5203069", "5625478", "5793395", "6005771", "6058028", "6165369"]) {
    const byName = new Map(playlistInformationFor(build).playlist_info.playlists.map((entry) => [entry.playlist_name, entry.image]));
    for (const [name, file] of Object.entries(tileSeason8Of)) {
      assert.equal(epicPlaylistImageOf(name, build), `/content/api/playlist-images/${file}`, `${build} ${name}`);
      assert.equal(byName.get(name), `/content/api/playlist-images/${file}`, `${build} ${name} page`);
    }
    assert.equal(epicPlaylistImageOf("Playlist_ShowdownAlt_Solo", build), null, `${build} Arena Solo`);
    assert.equal(epicPlaylistImageOf("Playlist_ShowdownAlt_Duos", build), null, `${build} Arena Duos`);
  }
  for (const name of ["Playlist_DefaultSolo", "Playlist_DefaultDuo", "Playlist_DefaultSquad"]) {
    assert.match(epicPlaylistImageOf(name, "5046157"), /BR_LobbyTileArt_/, `7.40 ${name}`);
    assert.match(epicPlaylistImageOf(name), /BR_LobbyTileArt_/, `admin panel ${name}`);
  }
  assert.equal(epicPlaylistImageOf("Playlist_DefaultSolo", "6337466"), season9SoloTile, "9.00 Solo is Season 9's");
  assert.match(epicPlaylistImageOf("Playlist_DefaultDuo", "6337466"), /BR_LobbyTileArt_Duo/, "9.00 Duos as before");
  assert.match(epicPlaylistImageOf("Playlist_DefaultSquad", "7609292"), /BR_LobbyTileArt_Squad/, "9.41 Squads as before");
});

test("11.00's default modes (both CLs) show Chapter 2's tiles, Season X's stay on 10.x", () => {
  const sha = { Playlist_DefaultSolo: "867508f824d65b998c1e11180306eeb720b1aa11", Playlist_DefaultDuo: "b73da22f5ef25695bd78814e0c708253a2cfd66b",
    Playlist_DefaultSquad: "4bca2b25311bd5b8c6bd4a4aa32b2bfa2fadbf78" };
  for (const [name, hash] of Object.entries(sha)) {
    for (const build of ["9562734", "9603448"]) assert.match(epicPlaylistImageOf(name, build), new RegExp(String.raw`/11BR_Launch_ModeTiles_\w+-1024x512-${hash}\.jpg$`), `${build} ${name}`);
    for (const build of ["7658179", "7955722", "9380822"]) assert.match(epicPlaylistImageOf(name, build), /\/10BR_Launch_ModeTiles_/, `${build} ${name}`);
  }
  const byName = new Map(playlistInformationFor("9562734").playlist_info.playlists.map((entry) => [entry.playlist_name, entry.image]));
  assert.equal(byName.get("Playlist_Respawn_24"), epicPlaylistImageOf("Playlist_Respawn_24", "9380822"));
  assert.equal(byName.get("Playlist_PlaygroundV2"), epicPlaylistImageOf("Playlist_PlaygroundV2", "9380822"));
});

const tileBuilds = Object.keys(buildVersions).filter((build) => Number(build) >= Number(v40));
const pageTiles = (build) => {
  const page = contentPage(undefined, undefined, build);
  const entries = page.playlistimages
    ? page.playlistimages.playlistimages.images.map((entry) => ({ name: entry.playlistname, image: entry.image }))
    : page.playlistinformation.playlist_info.playlists.map((entry) => ({ name: entry.playlist_name, image: entry.image, border: entry.special_border }));
  return { page, entries, byName: new Map(entries.map((entry) => [entry.name, entry])) };
};

test("every build from 4.0 to 11.31 gives every playlist it serves Epic's tile, or none where Epic made none, and names no other", () => {
  assert.deepEqual([tileBuilds[0], tileBuilds.at(-1)], ["4039451", "14643651"]);
  assert.deepEqual(Object.keys(tileOf).sort(), Object.keys(epicPlaylistImages).sort(), "the table covers every Epic tile Core serves");
  for (const build of tileBuilds) {
    const { page, entries, byName } = pageTiles(build);
    assert.equal(byName.size, entries.length, `${build}: each playlist once`);
    const served = ["Playlist_DefaultSolo", "Playlist_DefaultDuo", "Playlist_DefaultSquad",
      ...ltms.filter((ltm) => ltm.playlistName && hasLtm(ltm.id, build)).map((ltm) => ltm.playlistName)];
    for (const name of served) {
      if (noEpicTile.includes(name) && !(Number(build) >= 11556442 && tileFrom1200Of.has(name)) && !tileFrom1241Of(name, build) && !laterPageTileOf(name, build)) {
        assert.equal(byName.get(name), undefined, `${build} ${name}: the default picture`);
        continue;
      }
      assert.equal(byName.get(name)?.image, expectedTile(name, build), `${build} ${name}`);
    }
    for (const { name, image, border } of entries) {
      assert.equal(image, expectedTile(name, build), `${build} ${name}: only Epic's tiles`);
      assert.ok(page._images_.includes(image), `${build} ${name} precached`);
      if (border !== undefined) assert.equal(border, name.startsWith("Playlist_Bling_") ? "HighStakes" : "None", `${build} ${name}'s border`);
    }
  }
});

test("7.00 to 7.40's Creative tile is Epic's CM_LobbyTileArt, no border, and 7.30's NFL Rumble its BR07 tile; earlier pages list them too", () => {
  const creative = epicTile("playlistinformation/CM_LobbyTileArt-1024x512-fbcd48db36552ccb1ab4021b722ea29d515377cc.jpg");
  const nfl = epicTile("playlistinformation/BR07_ModeTile_NFL_TeamRumble-1024x512-6facfc07214965dc2211d703904607a30c68d08a.jpg");
  for (const build of ["4629139", "4667333", "4727874", "4834550", "5046157"]) {
    const entries = playlistInformationFor(build).playlist_info.playlists;
    assert.deepEqual(entries.find((entry) => entry.playlist_name === "Playlist_PlaygroundV2"),
      { image: creative, playlist_name: "Playlist_PlaygroundV2", special_border: "None", _type: "FortPlaylistInfo" }, build);
    assert.ok(contentPage(undefined, undefined, build)._images_.includes(creative), `${build} precaches it`);
    if (Number(build) >= 4834550) assert.equal(entries.find((entry) => entry.playlist_name === "Playlist_Omaha")?.image, nfl, `${build} NFL Rumble`);
    assert.equal(entries.some((entry) => entry.playlist_name === "Playlist_Music_Highest"), false, `${build}: Party at Pleasant Park keeps the default`);
  }
  for (const build of tileBuilds.filter((build) => Number(build) < 4629139)) {
    const { byName, page } = pageTiles(build);
    // Every build's page lists every LTM's playlist (no build range, owner 2026-12-11): the client takes only its own.
    for (const name of ["Playlist_PlaygroundV2", "Playlist_Omaha"]) assert.ok(byName.get(name), `${build} lists ${name}`);
    assert.ok(page._images_.length, build);
  }
});

test("every tile is a picture the backend serves itself, Epic's file byte for byte, never Epic's CDN (PongooDev/CoreV2#1017)", () => {
  const dir = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..", "src", "services", "content", "playlist-images");
  const files = new Set(fs.readdirSync(dir));
  for (const build of tileBuilds) {
    for (const { name, image } of pageTiles(build).entries) {
      assert.match(image, /^\/content\/api\/playlist-images\/[\w.()-]+-[0-9a-f]{40}\.(png|jpg)$/, `${build} ${name}`);
      assert.ok(files.has(image.split("/").pop()), `${build} ${name}: its file is in the repo`);
      assert.equal(imageHostOf(image), null, `${build} ${name}: no outside host`);
    }
  }
  // Each file's SHA-1 is the hash in its name (Epic's, as on its CDN).
  for (const file of files) {
    const hash = /-([0-9a-f]{40})\.(png|jpg)$/.exec(file)?.[1];
    assert.ok(hash, file);
    assert.equal(crypto.createHash("sha1").update(fs.readFileSync(path.join(dir, file))).digest("hex"), hash, file);
  }
});

test("the backend serves the tiles on the address the client asked on, and nothing but them (PongooDev/CoreV2#1017)", async () => {
  const backend = await startBackend();
  try {
    for (const [build, agent] of [[v40, `Fortnite/++Fortnite+Release-4.0-CL-${v40} Windows/10.0.19045.1.768.64bit`],
      ["11556442", "Fortnite/++Fortnite+Release-12.00-CL-11556442 Windows/10.0.19045.1.768.64bit"]]) {
      const page = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/content/api/pages/fortnite-game", headers: { "User-Agent": agent } });
      const entries = page.body.playlistimages?.playlistimages.images ?? page.body.playlistinformation.playlist_info.playlists;
      const solo = entries.find((entry) => (entry.playlistname ?? entry.playlist_name) === "Playlist_DefaultSolo").image;
      assert.equal(solo, `http://127.0.0.1:${backend.port}${epicPlaylistImageOf("Playlist_DefaultSolo", build)}`, build);
      assert.ok(page.body._images_.includes(solo), `${build} precached`);
      const tile = await fetch(solo);
      assert.equal(tile.status, 200, build);
      assert.equal(tile.headers.get("content-type"), solo.endsWith(".png") ? "image/png" : "image/jpeg", build);
      assert.equal(crypto.createHash("sha1").update(Buffer.from(await tile.arrayBuffer())).digest("hex"), /-([0-9a-f]{40})\.\w+$/.exec(solo)[1], build);
    }
    const battleLab = await fetch(`http://127.0.0.1:${backend.port}${epicPlaylistImages.Playlist_BattleLab}`);
    assert.equal(battleLab.status, 200, "a name with brackets");
    for (const name of ["nope.jpg", "..%2Fplaylistimages.js", "%2E%2E%2F%2E%2E%2Fpages.js"]) {
      assert.equal((await fetch(`http://127.0.0.1:${backend.port}${playlistImagePath}/${name}`)).status, 404, name);
    }
  } finally {
    backend.close();
  }
});

test("Battle Lab's tile is on 11.31's and 12.00's pages; 12.00's default modes have Season 2's tiles, 11.31 Season 1's (#1017)", () => {
  const battleLab = epicTile("playlistinformation/v94/11BR_BattleLabs_PlaylistTile-(2)-1024x512-ca5f4e84a2941264f787239caa5458d0eabd39e3.jpg");
  for (const build of ["10800459", "11556442"]) {
    const byName = new Map(playlistInformationFor(build).playlist_info.playlists.map((entry) => [entry.playlist_name, entry.image]));
    assert.equal(byName.get("Playlist_BattleLab"), battleLab, build);
    const season = build === "11556442" ? "12BR" : "11BR";
    assert.match(byName.get("Playlist_DefaultSolo"), new RegExp(`/${season}_Launch_ModeTiles_Solo-1024x512-`), build);
    assert.match(byName.get("Playlist_DefaultDuo"), new RegExp(`/${season}_Launch_ModeTiles_Duos-1024x512-`), build);
    assert.match(byName.get("Playlist_DefaultSquad"), new RegExp(`/${season}_Launch_ModeTiles_Squad-1024x512-`), build);
  }
  // Builds before Battle Lab list it too (no build range, owner 2026-12-11).
  const page1130 = playlistInformationFor("10708866").playlist_info.playlists.map((entry) => entry.playlist_name);
  assert.equal(page1130.includes("Playlist_BattleLab"), true);
});

test("12.00's page uses Epic's Season 12 playlistinformation tiles and violators; 11.50 keeps its own (#1017)", () => {
  const page = (build) => new Map(playlistInformationFor(build).playlist_info.playlists.map((entry) => [entry.playlist_name, entry]));
  const s12 = page("11556442");
  const expected = {
    Playlist_DefaultSolo: "12BR_Launch_ModeTiles_Solo-1024x512-460d72f663f55867b48e312ff081f7ade9566985.jpg",
    Playlist_DefaultDuo: "12BR_Launch_ModeTiles_Duos-1024x512-fc85e8eb28e7653de52038bca3f24072ffeaea53.jpg",
    Playlist_DefaultSquad: "12BR_Launch_ModeTiles_Squad-1024x512-8e48583fb4a2eed566bdccd506bcb1fc3cc2fb84.jpg",
    Playlist_Trios: "12BR_Launch_ModeTiles_Trios-1024x512-4f75aad3276f783b296fa73f20275e2deda85259.jpg",
    Playlist_Blitz_Squad: "11BR_In-Game_LTM_Blitz_Masked_ModeTile-1024x512-ca1788d0b956e789da358481747272e1bb64c710.jpg",
    Playlist_Omaha: "11BR_NFL_Playlist_Tile-1024x512-767f5e54a71ef1c9fbd4bfdb8c8ec3b15aac8a5e.jpg",
    Playlist_Vamp_Solo: "BR_LTM_Siphon-1024x512-66cb27084be50387682989b50a01dbc9e42f5a5d.jpg",
    Playlist_Gungame_Reverse: "09BR_14DoS_LTM_GunGame_ModeTile-1024x512-409bcc8860d5bd4342f61b9ce0e9f39da7e05ddf.jpg",
    Playlist_Creative_ZebraWallet_V: "10BR_ZoneWars_In-Game_ModeTile_Black-1024x512-23ba95e82931361ce535a643fdac54e120254374.jpg",
    Playlist_BattleLab: "11BR_BattleLabs_PlaylistTile-(2)-1024x512-ca5f4e84a2941264f787239caa5458d0eabd39e3.jpg"
  };
  for (const [name, file] of Object.entries(expected)) assert.equal(s12.get(name)?.image, `${playlistImagePath}/${file}`, name);
  assert.equal(s12.get("Playlist_Creative_ZebraWallet_V").violator, "PARTY FFA");
  assert.equal(s12.get("Playlist_Hover_64").violator, "Large Team Mode");
  assert.equal(s12.get("Playlist_Creative_Hyena_G").violator, "COMMUNITY CREATION");
  assert.equal(s12.get("Playlist_DefaultSolo").violator, undefined);
  const s11 = page("11265652");
  assert.match(s11.get("Playlist_DefaultSolo").image, /\/11BR_Launch_ModeTiles_Solo-/);
  assert.match(s11.get("Playlist_Blitz_Squad").image, /\/BR04_LTM_Blitz-/);
  assert.match(s11.get("Playlist_Gungame_Reverse").image, /\/09BR_14DoS_LTM_GunGame_ModeTile-/, "Arsenal has 12.00's (#591)");
  assert.equal(s11.get("Playlist_Hover_64").violator, undefined);
  assert.equal(s11.get("Playlist_Creative_Hyena_G").violator, "COMMUNITY CREATED");
});

// #591: the modes the panel can turn on whose tile keeps the client's default picture, by PlaylistName. Epic made no tile for them, or none is
// recorded. A new mode needs a picture (playlistimages.js) or a line here.
const withoutPicture = {
  "Sky Supply and Impact, which never ran": ["SkySupply", "SkySupply_Duos", "SkySupply_Squads", "Impact_Solo", "Impact_Duos", "Impact_Squads"],
  "6.10's default modes with glider redeploy": ["GRD_Solo", "GRD_Duos", "GRD_Squads"],
  "7.30's Party at Pleasant Park and 8.51's Unvaulting": ["Music_Highest"],
  "14.50's Lachlan's Pickaxe Frenzy, a cup": ["Nickel_Trios"],
  "tournaments and Arena, whose tile is tournamentinformation's": ["Showdown_Solo", "Showdown_Duos", "Showdown_Squads", "ShowdownAlt_Solo", "ShowdownAlt_Duos",
    "ShowdownAlt_Trios", "ShowdownAlt_Squads", "ShowdownTournament_Solo", "ShowdownTournament_Duos", "ShowdownTournament_Trios", "ShowdownTournament_Squads",
    "ShowdownTournament_CobaltHT_Trios", "ShowdownTournament_CobaltHT_Duos", "Deimos_SoloShow", "Deimos_DuoShow", "Deimos_SquadShow", "Deimos_Solo_WinterShow", "Deimos_Duo_WinterShow", "Deimos_Squad_WinterShow"],
  "Creative islands no page has a tile for: Echo Point, Vertigo, Retribution, Mansion of Power, Search and Destroy": ["Creative_EpicPanda", "Creative_Splf",
    "Creative_Hyena_Z", "Creative_Hyena_M", "Creative_SourDropper_1_BF", "Creative_SourDropper_2_BF"],
  "10.40's Creative playlists without an island of their own": ["Creative_FFA_v1", "Creative_LTM_v1", "Creative_TDM_v1", "Creative_TDM_v2", "Creative_LTM_16_2v14",
    "Creative_LTM_16_8v8", "Creative_LTM_16_Coop", "Creative_LTM_16_FFA", "Creative_LTM_40_FFA", "Creative_LTM_40_v1", "Creative_LTM_40_v3", "Creative_LTM_Solo_1",
    "Creative_LTM_Solo_2", "Creative_LTM_Solo_3", "Creative_LTM_Squad_1", "Creative_LTM_Squad_FFA_1", "Creative_LTM_Squad_FFA_2", "Creative_Map_16",
    "Creative_Map_40", "Creative_Map_60", "Creative_Map_100"]
};
test("no mode the panel can turn on lacks a picture on a build that has it, but the ones named here (#591)", () => {
  const named = new Set(Object.values(withoutPicture).flat().map((name) => `Playlist_${name}`));
  const switchable = ltms.filter(({ id, playlistName }) => playlistName && ltmIds.includes(id));
  const lacking = new Map();
  for (const build of tileBuilds) {
    const { byName } = pageTiles(build);
    for (const { id, playlistName } of switchable) {
      if (hasLtm(id, build) && !byName.get(playlistName)?.image) lacking.set(playlistName, [...(lacking.get(playlistName) ?? []), build]);
    }
  }
  for (const [name, builds] of lacking) assert.ok(named.has(name), `${name} has no picture on ${builds.join(", ")}`);
  assert.deepEqual([...named].filter((name) => !lacking.has(name)), [], "named here, but it has one everywhere");
});

test("Operation: Knockout's Duos have its Squads' tile from 12.40 on, and Arsenal, One Shot's Duos and 10.40's islands 12.00's (#591)", () => {
  for (const build of ["12837456", "13498980"]) {
    assert.match(epicPlaylistImageOf("Playlist_Cobalt_Duos_P_Respawn", build), /\/12BR_Knockout_PlaylistTile-/);
    assert.equal(epicPlaylistImageOf("Playlist_Cobalt_Duos_P_Respawn", build), epicPlaylistImageOf("Playlist_Cobalt_Squads_P_Respawn", build));
  }
  for (const [name, tile] of Object.entries(tileOfLaterPage)) {
    assert.ok(epicPlaylistImageOf(name, "7658179")?.startsWith(`${playlistImagePath}/${tile}`), name);
    assert.equal(epicPlaylistImageOf(name, "7609292"), null, `${name} on 9.41`);
  }
});

test("12.21's Spy Games Operations have the Season 12 page's tiles, files whose SHA-1 is the hash in their names (Core-Backend #518)", () => {
  const byName = new Map(playlistInformationFor("12353830").playlist_info.playlists.map((entry) => [entry.playlist_name, entry.image]));
  for (const [name, file] of [["Playlist_Rumble_Op", "DropZone-1024x512-22ae7474a6c8bdf181e6cee1c546b341b4438fd9.jpg"],
    ["Playlist_Cobalt_Squads_P_Respawn", "12BR_Knockout_PlaylistTile-1024x512-455f3aa88d1c74b606b17f84852a4c1bbd82eedb.jpg"]]) {
    assert.ok(byName.get(name)?.endsWith(`/${file}`), name);
    const bytes = fs.readFileSync(new URL(`../src/services/content/playlist-images/${file}`, import.meta.url));
    assert.equal(crypto.createHash("sha1").update(bytes).digest("hex"), file.match(/-([0-9a-f]{40})\.jpg$/)[1], file);
  }
  const before = new Map(playlistInformationFor("11883027").playlist_info.playlists.map((entry) => [entry.playlist_name, entry.image]));
  assert.equal(before.has("Playlist_Rumble_Op"), true, "every build's page lists it (no build range, owner 2026-12-11)");
});
