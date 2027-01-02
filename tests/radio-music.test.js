import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import zlib from "node:zlib";
import { creativeVideosValue } from "../src/services/content/creativevideos.js";
import { imageHosts } from "../src/services/content/imagehosts.js";
import { partyRoyaleVideoFile, partyRoyaleVideoValue } from "../src/services/content/partyroyale.js";
import { loadRadioMusic, radioMusicShow, radioMusicValue, radioStations, radioStationsFor } from "../src/services/content/radiostations.js";
import { get, post, startBackend } from "./helpers.js";

// Core-Backend #606: the host's own music on the car radio's stations (13.40 on, services/content/radiostations.js). The files here
// are boxes alone, with no sound in them.
const partyRoyale = "DGeVaWdcXtfpbAaP";
const yonder = "GEviYjIhzVVzJufW";
const beatBox = "BXrDueZkosvNvxtx";
const cdn = "http://fortnite-vod.akamaized.net";
const address = "https://media.example.com/mix.mp4";

const u32 = (...values) => {
  const buffer = Buffer.alloc(values.length * 4);
  values.forEach((value, at) => buffer.writeUInt32BE(value, at * 4));
  return buffer;
};
const box = (type, ...parts) => {
  const body = Buffer.concat(parts);
  return Buffer.concat([u32(body.length + 8), Buffer.from(type, "latin1"), body]);
};
// The sound's kind as the esds box has it: 0x40 AAC, 0x6b MP3.
const esds = (kind) => box("esds", u32(0), Buffer.from([3, 0x80, 0x80, 0x80, 21, 0, 1, 0, 4, 13, kind]), Buffer.alloc(12));
const track = (codec, from, kind = 0x40) => box("trak", box("tkhd", u32(0, 0, 0, 1, 0, 90000), Buffer.alloc(60)),
  box("mdia", box("mdhd", u32(0, 0, 0, 1000, 90000, 0)), box("minf", box("stbl",
    box("stsd", u32(0, 1), box(codec, Buffer.alloc(28), ...(codec === "mp4a" ? [esds(kind)] : []))),
    box("stts", u32(0, 1, 2, 45000)), box("stsc", u32(0, 1, 1, 2, 1)), box("stsz", u32(0, 0, 2, 4, 4)), box("stco", u32(0, 1, from))))));
const ftyp = box("ftyp", Buffer.from("M4A \0\0\0\0", "latin1"));
const mdat = box("mdat", Buffer.from("SONGLAST"));
const moov = (tracks, from) => box("moov", box("mvhd", u32(0, 0, 0, 1000, 90000), Buffer.alloc(80)), ...tracks.map(([codec, kind]) => track(codec, from, kind)));
const file = (...tracks) => Buffer.concat([ftyp, moov(tracks, ftyp.length + moov(tracks, 0).length + 8), mdat]);
const readBlurl = (body) => JSON.parse(zlib.inflateSync(body.subarray(8)).toString("utf8"));

test("the stations are the radio's own, and each takes a file's name, an address or nothing (#606)", () => {
  assert.deepEqual(radioStations.map(({ id, name }) => [id, name]), radioStationsFor("15014719").radioStationList.stations.map(({ resourceID, title }) => [resourceID, title]));
  assert.deepEqual(radioMusicValue({ [yonder]: " mix.m4a ", [beatBox]: `${address}#t` }), { [yonder]: "mix.m4a", [beatBox]: address });
  assert.deepEqual(radioMusicValue({ [yonder]: "" }, { [yonder]: "mix.m4a", [beatBox]: "b.mp4" }), { [beatBox]: "b.mp4" });
  for (const bad of [null, [], "mix.m4a", { fTpbbVJbTHfGrFnH: "mix.m4a" }, { __proto__x: "mix.m4a" }, ...["mix.mp3", "../mix.m4a", "a\\mix.m4a", ".mix.m4a", null, 5, "http://127.0.0.1/a.mp4", "http://192.168.1.5/a.mp4",
    "http://localhost/a.mp4", "https://me:pw@example.com/a.mp4", "https://example.com/a.m4a", "https://example.com/a.mp3", "file:///C:/a.mp4"].map((music) => ({ [yonder]: music }))]) {
    assert.equal(radioMusicValue(bad), undefined, JSON.stringify(bad));
  }
  assert.deepEqual(loadRadioMusic({ [yonder]: "mix.m4a", [beatBox]: "http://10.0.0.1/a.mp4", other: "x.mp4" }), { [yonder]: "mix.m4a" });
  assert.deepEqual([loadRadioMusic(undefined), loadRadioMusic("x"), loadRadioMusic([])], [{}, {}, {}]);
  assert.equal(partyRoyaleVideoValue("mix.m4a"), null, "a screen needs a picture");
  assert.deepEqual(creativeVideosValue([{ id: beatBox, video: "a.mp4" }]), [{ id: beatBox, video: "a.mp4" }], "a saved list with Beat Box's id is kept");
});

test("only a station with music on a build with the radio is changed, and only a set address or file is reachable", () => {
  const settings = { radioMusic: { [yonder]: address, [partyRoyale]: address } };
  for (const { id } of radioStations) assert.equal(radioMusicShow(id, ["14113327"], {}), null);
  assert.equal(radioMusicShow(yonder, ["13884634"], settings), null, "13.30 has no radio");
  assert.equal(radioMusicShow(beatBox, ["14113327"], settings), null);
  const playlists = [{ type: "master", language: "en", url: address }];
  assert.deepEqual(radioMusicShow(yonder, ["15341163"], settings).blurl, { ucp: "a", audioonly: true, partysync: false, playlists });
  assert.deepEqual(radioMusicShow(partyRoyale, ["14113327"], settings).blurl, { audioonly: true, partysync: false, playlists }, "the station players without licensed audio hear");
  assert.ok(imageHosts(settings).has("media.example.com:443"));
  assert.ok(!imageHosts({ radioMusic: {} }).has("media.example.com:443"));
  assert.equal(partyRoyaleVideoFile("/core-party-royale/mix.m4a", settings), null);
});

test("the admin panel's music is what a station plays, the same moment in every car, and Epic's own comes back", async () => {
  const asked = [];
  const epics = Buffer.from("Epic's own answer");
  const upstream = http.createServer((req, res) => {
    asked.push(req.url);
    res.end(epics);
  });
  upstream.listen(0, "127.0.0.1");
  await once(upstream, "listening");
  const backend = await startBackend({ videoUpstream: () => ({ request: http.request, host: "127.0.0.1", port: upstream.address().port }),
    askVideoSite: async (url) => (url.pathname === "/mix.mp4" ? { status: 206, contentRange: "bytes 1-16/900" } : { status: 200 }) });
  const fetch = (url, changelist = "14113327", headers = {}) => new Promise((resolve, reject) => {
    http.get({ host: "127.0.0.1", port: backend.port, path: url,
      headers: { Host: new URL(url).host, "User-Agent": `Fortnite/++Fortnite+Release-13.40-CL-${changelist} Windows/10.0.19045.1.768.64bit`, ...headers } }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => resolve({ status: response.statusCode, headers: response.headers, body: Buffer.concat(chunks) }));
    }).on("error", reject);
  });
  const station = async (vuid, changelist) => (await fetch(`${cdn}/${vuid}/master.blurl`, changelist)).body;
  const choose = (radioMusic) => post(backend.port, "/admin/api/settings", undefined, { radioMusic });
  try {
    const before = await Promise.all(radioStations.map(({ id }) => station(id)));
    const page = (await get(backend.port, "/admin/api/party-royale")).body;
    assert.deepEqual([page.stations, page.music], [radioStations, []]);
    assert.deepEqual((await get(backend.port, "/admin/api/settings")).body.radioMusic, {});

    const folder = path.join(backend.dataDir, "party-royale-videos");
    const song = file(["mp4a"]);
    fs.writeFileSync(path.join(folder, "My mix é.m4a"), song);
    fs.writeFileSync(path.join(folder, "clip.mp4"), file(["avc1"], ["mp4a"]));
    fs.writeFileSync(path.join(folder, "copied.mp4"), file(["mp4a", 0x6b]));
    fs.writeFileSync(path.join(folder, "lossless.m4a"), file(["alac"]));
    fs.writeFileSync(path.join(folder, "late.m4a"), Buffer.concat([ftyp, mdat, moov([["mp4a"]], 0)]));
    fs.writeFileSync(path.join(folder, "song.mp3"), "ID3");
    const { music, videos } = (await get(backend.port, "/admin/api/party-royale")).body;
    const problems = Object.fromEntries(music.map(({ name, problem }) => [name, problem]));
    assert.deepEqual(Object.keys(problems).sort(), ["My mix é.m4a", "clip.mp4", "copied.mp4", "late.m4a", "lossless.m4a"].sort());
    assert.deepEqual([problems["My mix é.m4a"], problems["clip.mp4"]], [null, null]);
    for (const name of ["copied.mp4", "lossless.m4a"]) assert.match(problems[name], /isn't AAC.*out\.m4a/);
    assert.match(problems["late.m4a"], /index is at its end/);
    assert.deepEqual(videos.map(({ name, problem }) => [name, Boolean(problem)]), [["clip.mp4", false], ["copied.mp4", true]], "the screens' own list");

    for (const bad of ["copied.mp4", "late.m4a", "missing.m4a", "song.mp3", "https://media.example.com/whole.mp4", "http://10.0.0.1/a.mp4"]) {
      assert.equal((await choose({ [yonder]: bad })).status, 400, bad);
    }
    assert.equal((await choose({ [yonder]: "My mix é.m4a" })).status, 200);
    assert.equal((await choose({ [beatBox]: address })).status, 200);
    const count = asked.length;
    const own = readBlurl(await station(yonder));
    // 90 seconds, over and over for two hours.
    assert.deepEqual([own.ucp, own.audioonly, own.partysync, own.duration], ["a", true, true, 7200]);
    assert.match(own.playlists[0].url, new RegExp(`^http://127\\.0\\.0\\.1:${backend.port}/core-party-royale/[0-9a-f]{24}\\.mp4$`));
    for (const build of ["14312695", "15014719", "15341163", "15526472", "15685441", "15913292", "15987165", "16163563", "16218553"]) assert.deepEqual(readBlurl(await station(yonder, build)), own, build);
    assert.equal(readBlurl(await station(beatBox)).playlists[0].url, address);
    assert.equal(asked.length, count, "Epic's CDN isn't asked for the host's own music");
    assert.deepEqual(await station(partyRoyale), before[0], "another station keeps its own");
    assert.deepEqual(await station(yonder, "13884634"), epics, "a build without the radio");

    const whole = await fetch(own.playlists[0].url);
    assert.deepEqual([whole.status, whole.headers["content-type"]], [200, "video/mp4"]);
    const sound = whole.body.subarray(whole.body.indexOf("mdat", 0, "latin1") + 4).toString("latin1");
    assert.equal(sound, "SONGLAST".repeat(80));
    const part = await fetch(own.playlists[0].url, "14113327", { Range: "bytes=4-7" });
    assert.deepEqual([part.status, part.body.toString("latin1")], [206, "ftyp"]);

    // Epic's own again: byte for byte as before, and the file is no longer served.
    assert.equal((await choose({ [yonder]: "", [beatBox]: "" })).status, 200);
    assert.deepEqual((await get(backend.port, "/admin/api/settings")).body.radioMusic, {});
    assert.deepEqual(await Promise.all(radioStations.map(({ id }) => station(id))), before);
    assert.equal((await fetch(own.playlists[0].url)).status, 404);
  } finally {
    backend.close();
    upstream.close();
  }
});
