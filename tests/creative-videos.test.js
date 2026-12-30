import dns from "node:dns";
import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import zlib from "node:zlib";
import { isLocalTarget } from "../src/network.js";
import { recentLogs } from "../src/log.js";
import { lookupOf, publicLookup } from "../src/proxy.js";
import { creativeVideoShow, creativeVideosProblem, creativeVideosValue, epicVideoId, epicVideoIds, longVideoIds } from "../src/services/content/creativevideos.js";
import { imageHostOf, imageHosts } from "../src/services/content/imagehosts.js";
import { get, post, startBackend } from "./helpers.js";

// PongooDev/CoreV2#1226: a host's own videos on Creative's TV, by its Custom Video ID (services/content/creativevideos.js).
// The file here is boxes alone, with no picture or sound in it.
const cdn = "http://fortnite-vod.akamaized.net";
const id = "MyIslandVideoABC";
const address = "https://media.example.com/video.mp4";

const box = (type, ...parts) => {
  const body = Buffer.concat(parts);
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length + 8, 0);
  head.write(type, 4, "latin1");
  return Buffer.concat([head, body]);
};
const track = (codec) => box("trak", box("stsd", Buffer.from([0, 0, 0, 0, 0, 0, 0, 1]), box(codec, Buffer.alloc(16))));
const goodVideo = Buffer.concat([box("ftyp", Buffer.from("isom\0\0\0\0", "latin1")), box("moov", box("mvhd", Buffer.alloc(100)), track("avc1"), track("mp4a")), box("mdat", Buffer.alloc(64, 7))]);
const readBlurl = (body) => JSON.parse(zlib.inflateSync(body.subarray(8)).toString("utf8"));

test("the list takes up to 50 different ids of letters and digits, each with a file or an address on the internet", () => {
  assert.deepEqual(creativeVideosValue([]), []);
  assert.deepEqual(creativeVideosValue([{ id, video: ` ${address}#t`, more: 1 }, { id: id.toLowerCase(), video: "own.mp4" }]), [{ id, video: address }, { id: id.toLowerCase(), video: "own.mp4" }]);
  const many = (count) => Array.from({ length: count }, (_, index) => ({ id: `video${index}`, video: "own.mp4" }));
  assert.equal(creativeVideosValue(many(50)).length, 50);
  for (const bad of [null, {}, many(51), [null], [{ id }], [{ id: "", video: address }], [{ id: 5, video: address }], [{ id: "ABCDEFGHIJKLMNOPQ", video: address }], [{ id: "../a", video: address }],
    [{ id: "core-party-royale", video: address }], [{ id, video: address }, { id, video: "own.mp4" }], [{ id, video: "../own.mp4" }], [{ id, video: "http://192.168.1.5/a.mp4" }],
    [{ id, video: "http://[::ffff:127.0.0.1]/a.mp4" }],
    // Party Royale's stage, the radio's stations: theirs to set.
    [{ id: "fTpbbVJbTHfGrFnH", video: address }], [{ id: "DGeVaWdcXtfpbAaP", video: address }], [{ id: "GEviYjIhzVVzJufW", video: address }]]) {
    assert.equal(creativeVideosValue(bad), undefined, JSON.stringify(bad)?.slice(0, 80));
    assert.ok(creativeVideosProblem(bad), JSON.stringify(bad)?.slice(0, 80));
  }
  assert.equal(creativeVideosProblem([{ id, video: address }, { id: "second", video: "own.mp4" }]), null);
  assert.match(creativeVideosProblem([{ id, video: address }, { id: "my video", video: address }]), /^The ID "my video" can't be used/);
  assert.match(creativeVideosProblem([{ id, video: "https://video.example/watch?v=1" }]), new RegExp(`^${id}: the video must be`));
});

test("only a build whose TV has the option is given a video, and only the exact id", () => {
  const settings = { creativeVideos: [{ id, video: address }] };
  for (const build of ["12905909", "14312695", "14354056"]) {
    assert.deepEqual(creativeVideoShow(id, [build], settings), { blurl: { partysync: false, playlists: [{ type: "master", language: "en", url: address }] } }, build);
  }
  assert.equal(creativeVideoShow(id, ["11371844"], settings), null);
  assert.equal(creativeVideoShow(id, [], settings), null);
  assert.equal(creativeVideoShow(id.toLowerCase(), ["14354056"], settings), null);
  assert.equal(creativeVideoShow(id, ["14354056"], {}), null);
  assert.ok(imageHosts(settings).has("media.example.com:443"));
  assert.ok(!imageHosts({ creativeVideos: [] }).has("media.example.com:443"));
});

test("a longer id of Epic's is found by the 16 characters the TV keeps, the host's own list first", () => {
  const [long] = epicVideoIds;
  const cut = long.slice(0, 16);
  assert.deepEqual(creativeVideoShow(cut, ["15070882"], {}), { programme: long });
  for (const each of epicVideoIds) assert.deepEqual(creativeVideoShow(each.slice(0, 16), ["15070882"], {}), { programme: each });
  assert.equal(creativeVideoShow(cut, ["11371844"], {}), null);
  assert.equal(creativeVideoShow(cut, ["15070882"], { creativeVideos: [{ id: cut, video: address }] }).blurl.playlists[0].url, address);
  assert.deepEqual([...longVideoIds(["ABCDEFGHIJKLMNOPQ", "ABCDEFGHIJKLMNOPR", "ZBCDEFGHIJKLMNOPQ", "short"])], [["ZBCDEFGHIJKLMNOP", "ZBCDEFGHIJKLMNOPQ"]], "a shared beginning names neither");
  // An entry with a link to Epic's video is passed on as Epic's.
  assert.deepEqual(creativeVideoShow("mine", ["15070882"], { creativeVideos: [{ id: "mine", video: `https://fortnite-vod.akamaized.net/${long}/master.m3u8` }] }), { programme: long });
  for (const text of [long, ` ${long} `, `${cdn}/${long}/master.blurl`, `https://fortnite-vod.akamaized.net/${long}/master.m3u8?a=1`, `fortnite-vod.akamaized.net/${long}`]) assert.equal(epicVideoId(text), long, text);
  for (const text of ["", undefined, "a b", "../x", address, `https://fortnite-vod.akamaized.net.example.com/${long}/a.m3u8`]) assert.equal(epicVideoId(text), null, String(text));
});

test("the admin panel fills in one of Epic's videos from its id or link, and says whether the CDN has it", async () => {
  const [long] = epicVideoIds;
  const upstream = http.createServer((req, res) => {
    res.statusCode = req.url === `/${long}/master.blurl` ? 200 : 404;
    res.end();
  });
  upstream.listen(0, "127.0.0.1");
  await once(upstream, "listening");
  const { port } = upstream.address();
  const backend = await startBackend({ videoUpstream: () => ({ request: http.request, host: "127.0.0.1", port }) });
  const ask = (text) => get(backend.port, `/admin/api/party-royale/epic-video?text=${encodeURIComponent(text)}`);
  try {
    assert.deepEqual((await ask(`${cdn}/${long}/master.blurl`)).body, { id: long, video: `https://fortnite-vod.akamaized.net/${long}/master.m3u8`, tvId: long.slice(0, 16), there: true });
    assert.equal((await ask("AnotherVideo")).body.there, false);
    assert.equal((await ask("fTpbbVJbTHfGrFnH")).body.tvId, null, "a screen's of Party Royale");
    assert.equal((await ask("https://example.com/a.mp4")).status, 400);
    upstream.close();
    upstream.closeAllConnections();
    assert.equal((await ask(long)).body.there, null, "the CDN can't be asked");
  } finally {
    backend.close();
    upstream.close();
  }
});

test("an id of Epic's that Core doesn't know plays with the 16 letters the panel gives for it", async () => {
  const unknown = "ZyXwVuTsRqPoNmLkJi";
  const asked = [];
  const upstream = http.createServer((req, res) => {
    asked.push(req.url);
    res.statusCode = req.url.startsWith(`/${unknown}/`) ? 200 : 404;
    res.end("epic");
  });
  upstream.listen(0, "127.0.0.1");
  await once(upstream, "listening");
  const backend = await startBackend({ videoUpstream: () => ({ request: http.request, host: "127.0.0.1", port: upstream.address().port }) });
  const tv = (vuid) => new Promise((resolve, reject) => {
    http.get({ host: "127.0.0.1", port: backend.port, path: `${cdn}/${vuid}/master.blurl`,
      headers: { Host: new URL(cdn).host, "User-Agent": "Fortnite/++Fortnite+Release-15.20-CL-15070882 Windows/10.0.19045.1.768.64bit" } }, (response) => {
      response.resume();
      response.on("end", () => resolve(response.statusCode));
    }).on("error", reject);
  });
  try {
    assert.ok(!epicVideoIds.includes(unknown));
    assert.equal(await tv(unknown.slice(0, 16)), 404, "cut, Epic doesn't know it");
    const { body: found } = await get(backend.port, `/admin/api/party-royale/epic-video?text=${unknown}`);
    assert.deepEqual(found, { id: unknown, video: `https://fortnite-vod.akamaized.net/${unknown}/master.m3u8`, tvId: unknown.slice(0, 16), there: true });
    assert.equal((await post(backend.port, "/admin/api/settings", undefined, { creativeVideos: [{ id: found.tvId, video: found.video }] })).status, 200);
    asked.length = 0;
    assert.equal(await tv(found.tvId), 200);
    assert.deepEqual(asked, [`/${unknown}/master.blurl`]);
    // The whole id, as "cheat tvvideo" sets it on the TV, needs no entry.
    assert.equal(await tv(unknown), 200);
  } finally {
    backend.close();
    upstream.close();
  }
});

test("no address leads to this PC or its network, by its IP or by what its name stands for", async () => {
  for (const local of ["127.0.0.1", "10.1.2.3", "192.168.1.5", "172.20.0.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "0.1.2.3", "224.0.0.1", "255.255.255.255", "::", "::1", "fd00::1", "fe80::1%4",
    "::ffff:10.0.0.1", "::ffff:7f00:1", "::ffff:c0a8:105"]) assert.equal(isLocalTarget(local), true, local);
  for (const open of ["8.8.8.8", "172.32.0.1", "::ffff:808:808", "2606:4700::1111"]) assert.equal(isLocalTarget(open), false, open);
  for (const url of ["http://[::ffff:127.0.0.1]/a.png", "http://[::ffff:192.168.1.5]/a.png", "http://2130706433/a.png", "http://0.1.2.3/a.png"]) assert.equal(imageHostOf(url), null, url);
  assert.equal(imageHostOf("http://8.8.8.8/a.png"), "8.8.8.8:80");

  const look = (addresses, options = {}) => new Promise((resolve) => {
    publicLookup("host.example", options, (error, ...found) => resolve(error ? error.code : found), (name, asked, answer) => answer(null, addresses));
  });
  const lan = { address: "192.168.1.5", family: 4 };
  const open = { address: "8.8.8.8", family: 4 };
  assert.equal(await look([lan]), "EACCES");
  assert.equal(await look([lan, { address: "::1", family: 6 }], { all: true }), "EACCES");
  assert.deepEqual(await look([lan, open]), ["8.8.8.8", 4]);
  assert.deepEqual(await look([lan, open], { all: true }), [[open]]);

  // Epic's own hosts are looked up as ever, whatever a router or DNS filter answers for them.
  for (const host of ["cdn2.unrealengine.com", "CDN2.unrealengine.com.", "static-assets-prod.s3.amazonaws.com", "fortnite-vod.akamaized.net"]) assert.equal(lookupOf(host), dns.lookup, host);
  for (const host of ["media.example.com", "fortnite-vod.akamaized.net.example.com"]) assert.equal(lookupOf(host), publicLookup, host);
});

test("the admin panel's list answers a TV's Custom Video ID, and every other id still goes to Epic's CDN", async () => {
  const asked = [];
  const upstream = http.createServer((req, res) => {
    asked.push(req.url);
    res.statusCode = 404;
    res.end("epic");
  });
  upstream.listen(0, "127.0.0.1");
  await once(upstream, "listening");
  const backend = await startBackend({ askVideoSite: async () => ({ status: 206, contentRange: "bytes 1-16/900" }),
    videoUpstream: () => ({ request: http.request, host: "127.0.0.1", port: upstream.address().port }) });
  const fetch = (url, changelist = "14354056") => new Promise((resolve, reject) => {
    http.get({ host: "127.0.0.1", port: backend.port, path: url,
      headers: { Host: new URL(url).host, "User-Agent": `Fortnite/++Fortnite+Release-14.20-CL-${changelist} Windows/10.0.19045.1.768.64bit` } }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => resolve({ status: response.statusCode, headers: response.headers, body: Buffer.concat(chunks) }));
    }).on("error", reject);
  });
  const save = (creativeVideos) => post(backend.port, "/admin/api/settings", undefined, { creativeVideos });
  const saved = async () => (await get(backend.port, "/admin/api/settings")).body.creativeVideos;
  try {
    assert.deepEqual(await saved(), [], "the list ships empty");
    assert.equal((await fetch(`${cdn}/${id}/master.blurl`)).status, 404);
    assert.deepEqual(asked, [`/${id}/master.blurl`]);

    await get(backend.port, "/admin/api/party-royale");
    const file = path.join(backend.dataDir, "party-royale-videos", "own.mp4");
    fs.writeFileSync(file, goodVideo);
    for (const bad of [[{ id, video: "missing.mp4" }], [{ id, video: "http://127.0.0.1/a.mp4" }], [{ id: "fTpbbVJbTHfGrFnH", video: "own.mp4" }], "x"]) assert.equal((await save(bad)).status, 400, JSON.stringify(bad));
    assert.deepEqual(await saved(), []);

    assert.equal((await save([{ id, video: "own.mp4" }, { id: "second", video: address }])).status, 200);
    const count = asked.length;
    const answer = await fetch(`${cdn}/${id}/master.blurl`);
    assert.equal(answer.headers["content-type"], "application/octet-stream");
    const blurl = readBlurl(answer.body);
    assert.equal(blurl.partysync, false);
    assert.match(blurl.playlists[0].url, new RegExp(`^http://127\\.0\\.0\\.1:${backend.port}/core-party-royale/[0-9a-f]{24}\\.mp4$`));
    const video = await fetch(blurl.playlists[0].url);
    assert.deepEqual([video.status, video.headers["content-type"]], [200, "video/mp4"]);
    assert.deepEqual(video.body, goodVideo);
    assert.equal(readBlurl((await fetch(`${cdn}/second/master.blurl`)).body).playlists[0].url, address);
    assert.equal(asked.length, count, "Epic isn't asked for the host's own videos");
    const lines = recentLogs(0, 2000).filter(({ category }) => category === "Video").map(({ message }) => message);
    assert.ok(lines.includes(`${id} (14354056): not in the admin panel's lists, asked for at Epic`), "asked for before it was added");
    assert.ok(lines.includes(`${id} (14354056): the host's own video, from this backend`));
    assert.ok(lines.includes("own.mp4: GET all of it"));

    // A file that is gone since doesn't keep the rest from being saved; a new entry with it is refused.
    fs.rmSync(file);
    assert.equal((await save([{ id, video: "own.mp4" }])).status, 200);
    assert.equal((await save([{ id, video: "own.mp4" }, { id: "third", video: "own.mp4" }])).status, 400);
    assert.equal((await fetch(blurl.playlists[0].url)).status, 404);

    // Off the list, neither the id nor the file is answered here.
    fs.writeFileSync(file, goodVideo);
    assert.equal((await save([])).status, 200);
    assert.equal((await fetch(blurl.playlists[0].url)).status, 404);
    assert.equal((await fetch(`${cdn}/${id}/master.blurl`)).body.toString(), "epic");
  } finally {
    backend.close();
    upstream.close();
  }
});
