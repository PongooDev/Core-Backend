import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import zlib from "node:zlib";
import { imageHosts } from "../src/services/content/imagehosts.js";
import { partyRoyaleRevisions, partyRoyaleShow, partyRoyaleShowsValue, partyRoyaleVideoFile, partyRoyaleVideoValue } from "../src/services/content/partyroyale.js";
import { videoAddressProblem } from "../src/proxy.js";
import { get, post, send, startBackend } from "./helpers.js";

// PongooDev/CoreV2#1162: what plays on Party Royale's screens (12.50 to 15.10, services/content/partyroyale.js). The files here are
// boxes alone, with no picture or sound in them.
const theatre = "zVEuFPigBeWeAVTu";
const stage = "fTpbbVJbTHfGrFnH";
const cdn = "http://fortnite-vod.akamaized.net";

const box = (type, ...parts) => {
  const body = Buffer.concat(parts.map((part) => Buffer.from(part)));
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length + 8, 0);
  head.write(type, 4, "latin1");
  return Buffer.concat([head, body]);
};
const mvhd = (seconds) => {
  const body = Buffer.alloc(100);
  body.writeUInt32BE(1000, 12);
  body.writeUInt32BE(seconds * 1000, 16);
  return box("mvhd", body);
};
const track = (codec) => box("trak", box("stsd", Buffer.from([0, 0, 0, 0, 0, 0, 0, 1]), box(codec, Buffer.alloc(16))));
const movie = (...codecs) => box("moov", mvhd(90), ...codecs.map(track));
const ftyp = box("ftyp", Buffer.from("isom\0\0\0\0", "latin1"));
const mdat = box("mdat", Buffer.alloc(64, 7));
const goodVideo = Buffer.concat([ftyp, movie("avc1", "mp4a"), mdat]);

const readBlurl = (body) => {
  assert.equal(body.toString("latin1", 0, 4), "blul");
  const text = zlib.inflateSync(body.subarray(8)).toString("utf8");
  assert.equal(body.readUInt32BE(4), Buffer.byteLength(text));
  return JSON.parse(text);
};

test("a host's video is an .mp4 name of the videos folder or an address the game can play (CoreV2#1162)", () => {
  assert.equal(partyRoyaleVideoValue(" show.mp4 "), "show.mp4");
  assert.equal(partyRoyaleVideoValue("https://example.com/a b/\"show\".mp4?x=1#t"), "https://example.com/a%20b/%22show%22.mp4?x=1");
  assert.equal(partyRoyaleVideoValue("http://example.com:8080/live/index.m3u8"), "http://example.com:8080/live/index.m3u8");
  for (const bad of ["", null, 5, "show.mkv", "../show.mp4", "a/show.mp4", "a\\show.mp4", "C:show.mp4", ".show.mp4", "show\n.mp4", "ftp://example.com/a.mp4", "javascript:a.mp4",
    "https://example.com/a.MP4", "https://example.com/watch?v=a.mp4", "https://user:pass@example.com/a.mp4", "http://localhost/a.mp4", "http://127.0.0.1/a.mp4", "http://192.168.1.5/a.mp4",
    "https://account-public-service-prod.ol.epicgames.com/a.mp4", `https://example.com/${"a".repeat(1000)}.mp4`]) {
    assert.equal(partyRoyaleVideoValue(bad), null, String(bad));
  }
  assert.deepEqual(partyRoyaleShowsValue({ stage: { show: "theatre", video: "x.mp4" } }), { theatre: { show: "theatre", video: "" }, stage: { show: "theatre", video: "" } });
  for (const bad of [null, [], "stage", { stage: null }, { stage: { show: "concert" } }, { stage: { show: "video", video: "" } }]) assert.equal(partyRoyaleShowsValue(bad), undefined);
});

test("only the builds with the screens are given a show, and only a shown address or file is reachable", () => {
  const address = "https://media.example.com/show.mp4";
  const settings = { partyRoyaleShows: partyRoyaleShowsValue({ stage: { show: "video", video: address }, theatre: { show: "stage" } }) };
  assert.equal(partyRoyaleShow(stage, ["12905909"], settings), null, "12.41 has no Party Royale");
  assert.equal(partyRoyaleShow(stage, ["14312695"], {}), null);
  assert.equal(partyRoyaleShow("DGeVaWdcXtfpbAaP", ["14312695"], settings), null);
  assert.deepEqual(partyRoyaleShow(theatre, ["13137020"], settings), { programme: stage });
  assert.deepEqual(partyRoyaleShow(stage, ["14312695"], settings).blurl, { partysync: false, playlists: [{ type: "master", language: "en", url: address }] });
  assert.ok(imageHosts(settings).has("media.example.com:443"));
  assert.ok(!imageHosts({}).has("media.example.com:443"));
  assert.equal(partyRoyaleVideoFile("/core-party-royale/show.mp4", settings), null);
  assert.equal(partyRoyaleVideoFile("/core-party-royale/../settings.json", settings), null);
  assert.equal(partyRoyaleVideoFile(`/${stage}/master.m3u8`, settings), undefined);
  assert.deepEqual(partyRoyaleRevisions(settings, "12905909"), {});
  const before = partyRoyaleRevisions({}, "14312695");
  const after = partyRoyaleRevisions({ partyRoyaleShows: partyRoyaleShowsValue({ stage: { show: "video", video: address } }) }, "14312695");
  assert.deepEqual(Object.keys(before), ["Papaya1", "Papaya2"]);
  assert.equal(before.Papaya1, after.Papaya1);
  assert.notEqual(before.Papaya2, after.Papaya2);
});

test("an address is refused when its site doesn't send the video in parts, as the game asks for it (CoreV2#1162)", async () => {
  const problem = (...answers) => videoAddressProblem("https://media.example.com/show.mp4", async () => {
    const answer = answers.shift();
    if (!answer) throw new Error("no answer");
    return answer;
  });
  assert.equal(await problem({ status: 206, contentRange: "bytes 1-16/900" }), null);
  assert.match(await problem({ status: 200 }), /only sends a video whole/);
  assert.match(await problem({ status: 206 }), /only sends a video whole/);
  assert.match(await problem({ status: 404 }), /answers 404/);
  assert.equal(await problem({ status: 302, location: "/files/show.mp4" }, { status: 206, contentRange: "bytes 1-16/900" }), null);
  assert.match(await problem({ status: 302, location: "https://other.example.com/show.mp4" }, { status: 200 }), /only sends a video whole/);
  assert.equal(await problem({ status: 302, location: "http://127.0.0.1/show.mp4" }, { status: 200 }), null, "a local address isn't asked");
  for (const unknown of [undefined, { status: 503 }, { status: 429 }]) assert.equal(await problem(unknown), null, "left to the players' games");

  const asked = [];
  const backend = await startBackend({ askVideoSite: async (url) => {
    asked.push(url.href);
    return url.pathname === "/parts.mp4" ? { status: 206, contentRange: "bytes 1-16/900" } : { status: 200 };
  } });
  try {
    const save = (body) => post(backend.port, "/admin/api/settings", undefined, body);
    const stageShows = (video) => save({ partyRoyaleShows: { stage: { show: "video", video } } });
    assert.equal((await stageShows("https://media.example.com/whole.mp4")).status, 400);
    assert.equal((await save({ creativeVideos: [{ id: "myVideo", video: "https://media.example.com/whole.mp4" }] })).status, 400);
    assert.equal((await stageShows("https://media.example.com/parts.mp4")).status, 200);
    assert.equal(asked.length, 3);
    assert.equal((await stageShows("https://media.example.com/live.m3u8")).status, 200);
    assert.equal(asked.length, 3, "a playlist's parts are files of their own");
  } finally {
    backend.close();
  }
});

test("the admin panel's choice is what each screen's programme answers, and a file is served in parts", async () => {
  const packed = (value) => {
    const json = Buffer.from(JSON.stringify(value));
    const head = Buffer.alloc(8);
    head.write("blul", 0, "latin1");
    head.writeUInt32BE(json.length, 4);
    return Buffer.concat([head, zlib.deflateSync(json)]);
  };
  const asked = [];
  const upstream = http.createServer((req, res) => {
    asked.push(req.url);
    res.end(packed({ partysync: false, playlists: [{ type: "master", language: "en", url: `https://fortnite-vod.akamaized.net/${req.url.split("/")[1]}/master.m3u8` }] }));
  });
  upstream.listen(0, "127.0.0.1");
  await once(upstream, "listening");
  const backend = await startBackend({ videoUpstream: () => ({ request: http.request, host: "127.0.0.1", port: upstream.address().port }) });
  const fetch = (url, changelist, headers = {}) => new Promise((resolve, reject) => {
    http.get({ host: "127.0.0.1", port: backend.port, path: url,
      headers: { Host: new URL(url).host, "User-Agent": `Fortnite/++Fortnite+Release-14.10-CL-${changelist} Windows/10.0.19045.1.768.64bit`, ...headers } }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => resolve({ status: response.statusCode, headers: response.headers, body: Buffer.concat(chunks) }));
    }).on("error", reject);
  });
  const urlOf = async (vuid, changelist) => readBlurl((await fetch(`${cdn}/${vuid}/master.blurl`, changelist)).body).playlists[0].url;
  const choose = (partyRoyaleShows) => post(backend.port, "/admin/api/settings", undefined, { partyRoyaleShows });
  try {
    assert.equal(await urlOf(stage, "14312695"), `${cdn}/${stage}/master.m3u8`);

    const page = await get(backend.port, "/admin/api/party-royale");
    assert.equal(page.status, 200);
    assert.deepEqual(page.body.screens.map(({ id }) => id), ["theatre", "stage"]);
    assert.deepEqual(page.body.videos, []);
    const folder = path.join(backend.dataDir, "party-royale-videos");
    fs.writeFileSync(path.join(folder, "My show é.mp4"), goodVideo);
    fs.writeFileSync(path.join(folder, "late.mp4"), Buffer.concat([ftyp, mdat, movie("avc1", "mp4a")]));
    fs.writeFileSync(path.join(folder, "hevc.mp4"), Buffer.concat([ftyp, movie("hvc1", "mp4a"), mdat]));
    fs.writeFileSync(path.join(folder, "text.mp4"), "not a video at all, only text");
    fs.writeFileSync(path.join(folder, "empty.mp4"), goodVideo.subarray(0, goodVideo.length - mdat.length));
    fs.writeFileSync(path.join(folder, "cut.mp4"), goodVideo.subarray(0, goodVideo.length - 1));
    fs.writeFileSync(path.join(folder, "open.mp4"), Buffer.concat([goodVideo.subarray(0, goodVideo.length - mdat.length), Buffer.from([0, 0, 0, 0]), mdat.subarray(4)]));
    fs.writeFileSync(path.join(folder, "notes.txt"), "x");
    fs.writeFileSync(path.join(backend.dataDir, "outside.mp4"), goodVideo);
    // A link needs rights a Windows user may not have.
    let linked = true;
    try {
      fs.symlinkSync(path.join(backend.dataDir, "outside.mp4"), path.join(folder, "link.mp4"));
    } catch {
      linked = false;
    }
    const videos = Object.fromEntries((await get(backend.port, "/admin/api/party-royale")).body.videos.map((video) => [video.name, video]));
    if (linked) {
      assert.match(videos["link.mp4"].problem, /no such file/);
      delete videos["link.mp4"];
    }
    assert.deepEqual(Object.keys(videos).sort(), ["My show é.mp4", "cut.mp4", "empty.mp4", "hevc.mp4", "late.mp4", "open.mp4", "text.mp4"].sort());
    assert.deepEqual([videos["My show é.mp4"].seconds, videos["My show é.mp4"].problem], [90, null]);
    assert.match(videos["late.mp4"].problem, /index is at its end/);
    assert.match(videos["hevc.mp4"].problem, /isn't H\.264/);
    assert.match(videos["text.mp4"].problem, /no MP4 file/);
    assert.match(videos["empty.mp4"].problem, /no video data/);
    assert.match(videos["cut.mp4"].problem, /its end is missing/);
    assert.match(videos["open.mp4"].problem, /how long its data is/);

    for (const video of ["late.mp4", "missing.mp4", "link.mp4", "../outside.mp4", "..\\outside.mp4", path.join(backend.dataDir, "outside.mp4"), "notes.txt",
      "file:///C:/a.mp4", "http://10.0.0.1/a.mp4"]) assert.equal((await choose({ stage: { show: "video", video } })).status, 400, video);
    assert.equal(await urlOf(stage, "14312695"), `${cdn}/${stage}/master.m3u8`);

    // The theatre's programme on the stage.
    assert.equal((await choose({ stage: { show: "theatre" } })).status, 200);
    assert.equal(await urlOf(stage, "13137020"), `${cdn}/${theatre}/master.m3u8`);
    assert.equal(asked.at(-1), `/${theatre}/master.blurl`);

    assert.equal((await choose({ stage: { show: "video", video: "My show é.mp4" } })).status, 200);
    const count = asked.length;
    const late = readBlurl((await fetch(`${cdn}/${stage}/master.blurl`, "14312695")).body);
    assert.equal(late.partysync, true);
    for (const build of ["14354056", "14550713", "14786821", "15014719"]) assert.deepEqual(readBlurl((await fetch(`${cdn}/${stage}/master.blurl`, build)).body), late, build);
    assert.equal(late.duration, 90);
    // On the backend itself, as the game's player goes round the proxy: by the connection's own address until the game has named one.
    assert.match(late.playlists[0].url, new RegExp(`^http://127\\.0\\.0\\.1:${backend.port}/core-party-royale/[0-9a-f]{24}\\.mp4$`));
    const straight = await globalThis.fetch(late.playlists[0].url, { headers: { Range: "bytes=4-7" } });
    assert.deepEqual([straight.status, straight.headers.get("content-range"), await straight.text()], [206, `bytes 4-7/${goodVideo.length}`, "ftyp"]);
    // CoreRedirect's requests name the address the launcher has.
    await fetch("http://play.example.com:40123/lightswitch/api/service/bulk/status", "14312695");
    assert.match(await urlOf(stage, "14312695"), /^http:\/\/play\.example\.com:40123\/core-party-royale\//);
    assert.equal(readBlurl((await fetch(`${cdn}/${stage}/master.blurl`, "13137020")).body).partysync, false);
    const whole = await fetch(late.playlists[0].url, "14312695");
    assert.equal(whole.status, 200);
    assert.equal(whole.headers["content-type"], "video/mp4");
    assert.deepEqual([whole.headers["content-length"], whole.headers["content-encoding"]], [String(goodVideo.length), undefined]);
    assert.deepEqual(whole.body, goodVideo);
    const part = await fetch(late.playlists[0].url, "14312695", { Range: "bytes=4-7" });
    assert.equal(part.status, 206);
    assert.equal(part.body.toString("latin1"), "ftyp");
    assert.equal(asked.length, count, "the CDN isn't asked for the host's own video");

    // Names a URL would change.
    for (const name of ["100% a#b & c+d;e.mp4", "a..b %20.mp4"]) {
      fs.writeFileSync(path.join(folder, name), goodVideo);
      assert.equal((await choose({ theatre: { show: "video", video: name } })).status, 200, name);
      assert.deepEqual((await fetch(await urlOf(theatre, "14550713"), "14550713")).body, goodVideo, name);
      fs.rmSync(path.join(folder, name));
    }

    // A large file: any part of it alone.
    fs.writeFileSync(path.join(folder, "large.mp4"), Buffer.concat([goodVideo.subarray(0, goodVideo.length - mdat.length), box("mdat", Buffer.alloc(32 * 1024 * 1024, 7), Buffer.from("last"))]));
    assert.equal((await choose({ theatre: { show: "video", video: "large.mp4" } })).status, 200);
    const large = await urlOf(theatre, "13137020");
    const tail = await fetch(large, "13137020", { Range: "bytes=-4" });
    assert.deepEqual([tail.status, tail.body.toString("latin1")], [206, "last"]);
    assert.equal((await fetch(`${cdn}/core-party-royale/outside.mp4`, "13137020")).status, 404);
    fs.rmSync(path.join(folder, "large.mp4"));
    assert.equal((await fetch(large, "13137020")).status, 404);
    assert.equal((await choose({ theatre: { show: "theatre" } })).status, 200);

    // Taken off the screen, the file is no longer served.
    assert.equal((await choose({ stage: { show: "stage" } })).status, 200);
    assert.equal((await fetch(late.playlists[0].url, "14312695")).status, 404);
    assert.equal(asked.length, count, "nor is the CDN asked for it");
    const saved = (await get(backend.port, "/admin/api/settings")).body.partyRoyaleShows;
    assert.deepEqual(saved, { theatre: { show: "theatre", video: "" }, stage: { show: "stage", video: "" } });
  } finally {
    backend.close();
    upstream.close();
  }
});
