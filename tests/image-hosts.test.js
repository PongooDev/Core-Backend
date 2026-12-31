import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import http from "node:http";
import zlib from "node:zlib";
import net from "node:net";
import tls from "node:tls";
import express from "express";
import { blurlOverHttp, enableProxy, forwardImageRequests, forwardVideoRequests } from "../src/proxy.js";
import { epicVideoHosts, imageHostOf, imageHosts, isImageHost } from "../src/services/content/imagehosts.js";
import { epicPlaylistImages } from "../src/services/content/playlistimages.js";
import { recentLogs } from "../src/log.js";
import { get, openTunnel, post, send, startBackend } from "./helpers.js";

// Core-Backend #260: a client on -httpproxy=<backend> sends its picture downloads here too. Epic's image CDN and the
// admin's picture hosts are tunnelled to the real site (services/content/imagehosts.js, proxy.js); nothing else is.
const v41Agent = "Fortnite/++Fortnite+Release-4.1-CL-4053532 Windows/10.0.19045.1.768.64bit";

const listen = async (server) => {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server.address().port;
};

test("4.1's content page names each playlist's picture under playlistimages.playlistimages.images (#260)", async () => {
  const backend = await startBackend();
  try {
    const page = await send({ host: "127.0.0.1", port: backend.port, method: "GET", path: "/content/api/pages/fortnite-game",
      headers: { "User-Agent": v41Agent } });
    assert.equal(page.status, 200);
    const { images } = page.body.playlistimages.playlistimages;
    const byName = Object.fromEntries(images.map((entry) => [entry.playlistname, entry.image]));
    for (const name of ["Playlist_DefaultSolo", "Playlist_DefaultDuo", "Playlist_DefaultSquad", "Playlist_Carmine"]) {
      // The backend's own copy, on the address the client asked on (PongooDev/CoreV2#1017): no tunnel needed.
      assert.equal(byName[name], `http://127.0.0.1:${backend.port}${epicPlaylistImages[name]}`, name);
    }
  } finally {
    backend.close();
  }
});

test("only Epic's image CDN and the admin's picture hosts are tunnelled, each on its own port", () => {
  assert.ok(isImageHost("cdn2.unrealengine.com:443"));
  assert.ok(isImageHost("CDN2.unrealengine.com:443"));
  assert.equal(isImageHost("cdn2.unrealengine.com:22"), false);
  assert.equal(isImageHost("example.com:443"), false);
  assert.equal(isImageHost("account-public-service-prod03.ol.epicgames.com:443"), false);
  assert.equal(isImageHost("cdn2.unrealengine.com"), false, "no port");
  assert.equal(isImageHost("cdn2.unrealengine.com:443/x"), false);
  // Epic's video CDN, where the lobby's cinematics stream from by vuid (11.21's Battle Pass and season trailers, #494).
  assert.ok(isImageHost("fortnite-vod.akamaized.net:443"));
  assert.equal(isImageHost("fortnite-vod.akamaized.net:80"), false);
  assert.equal(isImageHost("other.akamaized.net:443"), false);
  // Epic's static asset bucket under its S3 name: 11.30/11.31's Creative hub rift pictures (CoreV2 #977). Only that bucket.
  assert.ok(isImageHost("static-assets-prod.s3.amazonaws.com:443"));
  assert.equal(isImageHost("static-assets-prod.s3.amazonaws.com:80"), false);
  assert.equal(isImageHost("other-bucket.s3.amazonaws.com:443"), false);
  assert.equal(isImageHost("s3.amazonaws.com:443"), false);

  const settings = {
    playlistImages: { Playlist_DefaultSolo: "https://pics.example.com/solo.png", Playlist_DefaultDuo: "http://old.example.org:8080/duo.png",
      Playlist_DefaultSquad: "/content/api/news-images/0123456789abcdef0123456789abcdef.png" },
    battleRoyaleNews: { title: "Hi", body: "There", image: "https://news.example.net/news.jpg" }
  };
  assert.ok(isImageHost("pics.example.com:443", settings));
  assert.ok(isImageHost("old.example.org:8080", settings));
  assert.ok(isImageHost("news.example.net:443", settings));
  assert.equal(isImageHost("pics.example.com:80", settings), false);
  assert.equal(isImageHost("other.example.com:443", settings), false);
  assert.ok(isImageHost("pics.example.com:443", {}, { playlistImages: settings.playlistImages }), "config.json's too");
  assert.equal(imageHosts(settings).size, 6);

  // Never Epic's API hosts (the backend's own), this PC or its network.
  for (const url of ["https://fortnite-public-service-prod11.ol.epicgames.com/a.png", "http://127.0.0.1:5595/a.png", "http://localhost/a.png",
    "http://192.168.1.4/a.png", "http://10.0.0.1/a.png", "http://[::1]/a.png", "http://0.0.0.0/a.png", "file:///C:/a.png", "not a url", "",
    "/content/api/news-images/0123456789abcdef0123456789abcdef.png"]) {
    assert.equal(imageHostOf(url), null, url);
  }
});

test("a CONNECT to a picture host is a plain tunnel to that host; any other is still the backend's own (#260)", async () => {
  // A stand-in site: whatever arrives is echoed back, so a TLS handshake from the backend would show up as such.
  const site = net.createServer((socket) => socket.pipe(socket));
  const sitePort = await listen(site);
  const proxy = http.createServer((req, res) => { res.statusCode = 404; res.end(); });
  await enableProxy(proxy, (target) => target === `127.0.0.1:${sitePort}`);
  const proxyPort = await listen(proxy);
  try {
    const req = http.request({ host: "127.0.0.1", port: proxyPort, method: "CONNECT", path: `127.0.0.1:${sitePort}` });
    req.end();
    const [response, socket] = await once(req, "connect");
    assert.equal(response.statusCode, 200);
    socket.write("ping");
    const [echo] = await once(socket, "data");
    assert.equal(echo.toString(), "ping", "the bytes reach the real site untouched");
    socket.destroy();

    // A host off the list gets the backend's own certificate, as Epic's hosts do.
    const tunnel = await new Promise((resolve, reject) => {
      const other = http.request({ host: "127.0.0.1", port: proxyPort, method: "CONNECT", path: "example.com:443" });
      other.on("connect", (_, raw) => {
        const secure = tls.connect({ socket: raw, servername: "example.com", rejectUnauthorized: false }, () => resolve(secure));
        secure.on("error", reject);
      });
      other.on("error", reject);
      other.end();
    });
    assert.equal(tunnel.authorized, false, "the backend's own self-signed certificate");
    tunnel.destroy();
  } finally {
    proxy.closeAllConnections();
    proxy.close();
    site.close();
  }
});

test("the backend's CONNECT to a host off the list is answered by the backend, not passed on", async () => {
  const backend = await startBackend();
  try {
    const tunnel = await openTunnel(backend.port, "example.com");
    assert.equal(tunnel.authorized, false, "the backend's own self-signed certificate");
    const response = await send({ createConnection: () => tunnel, path: "/a.png", headers: { Host: "example.com", "User-Agent": v41Agent } });
    assert.equal(response.status, 404, "the backend's routes answer");
  } finally {
    backend.close();
  }
});

test("a plain http:// picture on a picture host is fetched from it; other absolute-form requests stay the backend's", async () => {
  const site = http.createServer((req, res) => {
    res.setHeader("Content-Type", "image/png");
    res.setHeader("X-Secret", "not passed on");
    res.end(`picture ${req.url} ${req.headers.host}`);
  });
  const sitePort = await listen(site);
  const app = express();
  app.use(forwardImageRequests((target) => target === `127.0.0.1:${sitePort}`));
  app.use((req, res) => res.status(404).send("backend"));
  const server = http.createServer(app);
  const port = await listen(server);
  try {
    const picture = await send({ host: "127.0.0.1", port, path: `http://127.0.0.1:${sitePort}/tiles/solo.png?v=1` });
    assert.equal(picture.status, 200);
    assert.equal(picture.headers["content-type"], "image/png");
    assert.equal(picture.headers["x-secret"], undefined);
    assert.equal(picture.body, `picture /tiles/solo.png?v=1 127.0.0.1:${sitePort}`);

    const posted = await send({ host: "127.0.0.1", port, method: "POST", path: `http://127.0.0.1:${sitePort}/tiles/solo.png` });
    assert.equal(posted.body, "backend", "only GET and HEAD");
    const other = await send({ host: "127.0.0.1", port, path: "http://example.com/a.png" });
    assert.equal(other.body, "backend");
  } finally {
    server.closeAllConnections();
    server.close();
    site.closeAllConnections();
    site.close();
  }
});

test("a video request that reaches the backend straight with Host: fortnite-vod.akamaized.net goes to Epic's CDN (#494)", async () => {
  // Stand-in for Epic's CDN: a cinematic Epic took down answers 404, one it still hosts its blurl.
  const cdn = http.createServer((req, res) => {
    if (req.url.startsWith("/gone/")) {
      res.statusCode = 404;
      res.setHeader("Content-Type", "application/xml");
      res.end("<Error><Code>NoSuchKey</Code></Error>");
      return;
    }
    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader("X-Secret", "not passed on");
    res.end(`blurl ${req.method} ${req.url} ${req.headers.host}`);
  });
  const cdnPort = await listen(cdn);
  const fetched = [];
  const app = express();
  app.use(forwardVideoRequests(epicVideoHosts, (hostname) => {
    fetched.push(hostname);
    return { request: http.request, host: "127.0.0.1", port: cdnPort };
  }));
  app.use((req, res) => res.status(404).send("backend"));
  const server = http.createServer(app);
  const port = await listen(server);
  const request = (path, host, method = "GET") => send({ host: "127.0.0.1", port, method, path, headers: { Host: host, "User-Agent": "Fortnite/++Fortnite+Release-11.21-CL-10481509 Windows/10.0.19045.1.768.64bit" } });
  try {
    const blurl = await request("/tfjtCWpXGwcKGxGV/master.blurl", "fortnite-vod.akamaized.net:5595");
    assert.equal(blurl.status, 200);
    assert.equal(blurl.headers["content-type"], "application/octet-stream");
    assert.equal(blurl.headers["x-secret"], undefined);
    assert.equal(blurl.body, "blurl GET /tfjtCWpXGwcKGxGV/master.blurl fortnite-vod.akamaized.net", "Epic's host, without the backend's port");

    const gone = await request("/gone/master.json", "FORTNITE-VOD.akamaized.net");
    assert.equal(gone.status, 404, "Epic's own 404 for a video it no longer hosts");
    assert.equal(gone.headers["content-type"], "application/xml");
    assert.deepEqual(fetched, ["fortnite-vod.akamaized.net", "fortnite-vod.akamaized.net"]);

    // 12.00's season trailer: the absolute-form http:// request the -httpproxy carries as is.
    const trailer = await request("http://fortnite-vod.akamaized.net:5595/KqnBrvsHnfYFXrvo/master.blurl", "fortnite-vod.akamaized.net:5595");
    assert.equal(trailer.status, 200);
    assert.equal(trailer.body, "blurl GET /KqnBrvsHnfYFXrvo/master.blurl fortnite-vod.akamaized.net");
    assert.equal((await request("http://example.com/x/master.blurl", "example.com")).body, "backend");
    fetched.pop();

    // Anything else stays the backend's: other hosts, and requests that aren't GET or HEAD.
    assert.equal((await request("/x/master.blurl", "127.0.0.1:5595")).body, "backend");
    assert.equal((await request("/x/master.blurl", "fortnite-vod.akamaized.net", "POST")).body, "backend");
    assert.equal(fetched.length, 2);
  } finally {
    server.close();
    cdn.close();
  }
});

test("a master.blurl's https:// playlists on the CDN are passed back as http://, so 12.00's player fetches them through the backend", async () => {
  const json = JSON.stringify({ playlists: [{ type: "master", language: "en", url: "https://fortnite-vod.akamaized.net/KqnBrvsHnfYFXrvo/master_en.m3u8",
    data: "#EXTM3U\nFLqw/KqnBrvsHnfYFXrvo_en_0_0.m3u8" }], subtitles: [{ url: "https://other.example.com/en.vtt" }] });
  const header = Buffer.alloc(8);
  header.write("blul", 0, "latin1");
  header.writeUInt32BE(Buffer.byteLength(json), 4);
  const blurl = Buffer.concat([header, zlib.deflateSync(Buffer.from(json))]);
  const cdn = http.createServer((req, res) => {
    if (req.url.endsWith(".blurl")) {
      res.setHeader("Content-Type", "application/octet-stream");
      res.setHeader("ETag", "\"cdn\"");
      return res.end(blurl);
    }
    res.setHeader("Content-Type", "application/vnd.apple.mpegurl");
    res.end(`playlist ${req.url}`);
  });
  const cdnPort = await listen(cdn);
  const app = express();
  app.use(forwardVideoRequests(epicVideoHosts, () => ({ request: http.request, host: "127.0.0.1", port: cdnPort })));
  const server = http.createServer(app);
  const port = await listen(server);
  const fetchRaw = (path) => new Promise((resolve, reject) => {
    http.get({ host: "127.0.0.1", port, path, headers: { Host: "fortnite-vod.akamaized.net:5595" } }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => resolve({ status: response.statusCode, headers: response.headers, body: Buffer.concat(chunks) }));
    }).on("error", reject);
  });
  try {
    const answer = await fetchRaw("http://fortnite-vod.akamaized.net/KqnBrvsHnfYFXrvo/master.blurl");
    assert.equal(answer.status, 200);
    assert.equal(answer.body.toString("latin1", 0, 4), "blul");
    const text = zlib.inflateSync(answer.body.subarray(8)).toString("utf8");
    assert.equal(answer.body.readUInt32BE(4), Buffer.byteLength(text));
    const parsed = JSON.parse(text);
    assert.equal(parsed.playlists[0].url, "http://fortnite-vod.akamaized.net/KqnBrvsHnfYFXrvo/master_en.m3u8");
    assert.equal(parsed.playlists[0].data, "#EXTM3U\nFLqw/KqnBrvsHnfYFXrvo_en_0_0.m3u8");
    assert.equal(parsed.subtitles[0].url, "https://other.example.com/en.vtt", "only the CDN's own URLs");
    assert.equal(Number(answer.headers["content-length"]), answer.body.length);
    assert.equal(answer.headers.etag, undefined);
    // The playlists then come as absolute-form http:// requests and are fetched from the CDN.
    const playlist = await fetchRaw("http://fortnite-vod.akamaized.net/KqnBrvsHnfYFXrvo/master_en.m3u8");
    assert.equal(playlist.body.toString(), "playlist /KqnBrvsHnfYFXrvo/master_en.m3u8");
    // Not a blurl: passed back as is.
    assert.equal(blurlOverHttp(Buffer.from("<Error/>"), "fortnite-vod.akamaized.net").toString(), "<Error/>");
    // 12.41's Creative TV default stream names Epic's Quicksilver CDN, an Epic host Core's redirect would send to the
    // backend without its name (CoreV2 #1154): its playlists come through the blurl's own host as well.
    const quicksilver = JSON.stringify({ partysync: false, playlists: [{ type: "master", language: "en",
      url: "https://cdn-0001.qstv.on.epicgames.com/uMgMeHviftMSnWav/master_en.m3u8" }] });
    const packed = Buffer.alloc(8);
    packed.write("blul", 0, "latin1");
    packed.writeUInt32BE(Buffer.byteLength(quicksilver), 4);
    const rewritten = blurlOverHttp(Buffer.concat([packed, zlib.deflateSync(Buffer.from(quicksilver))]), "fortnite-vod.akamaized.net");
    assert.equal(JSON.parse(zlib.inflateSync(rewritten.subarray(8)).toString("utf8")).playlists[0].url,
      "http://fortnite-vod.akamaized.net/uMgMeHviftMSnWav/master_en.m3u8");
  } finally {
    server.close();
    cdn.close();
  }
});

test("13.40's and 14.00's Party Royale radio station plays the main stage's stream, sound only; other builds and stations keep their own", async () => {
  const stage = `#EXTM3U
#EXT-X-VERSION:7
#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="group_audio",NAME="audio_4",DEFAULT=YES,URI="v/en_4.m3u8"
#EXT-X-EPICGAMES-CUSTOM:BFRAMES=1
#EXT-X-STREAM-INF:BANDWIDTH=943800,RESOLUTION=512x288,CODECS="avc1.640015,mp4a.40.2",AUDIO="group_audio",FRAME-RATE=30.000
v/en_3.m3u8

#EXT-X-STREAM-INF:BANDWIDTH=211200,CODECS="mp4a.40.2",AUDIO="group_audio"
v/en_4.m3u8
`;
  const pack = (value) => {
    const json = Buffer.from(JSON.stringify(value));
    const header = Buffer.alloc(8);
    header.write("blul", 0, "latin1");
    header.writeUInt32BE(json.length, 4);
    return Buffer.concat([header, zlib.deflateSync(json)]);
  };
  const asked = [];
  const cdn = http.createServer((req, res) => {
    asked.push(req.url);
    const [, vuid, file] = req.url.split("/");
    res.end(file === "master.blurl"
      ? pack({ partysync: false, playlists: [{ type: "master", language: "en", url: `https://cdn-0001.qstv.on.epicgames.com/${vuid}/master_en_v2.m3u8` }] })
      : stage);
  });
  const cdnPort = await listen(cdn);
  const app = express();
  app.use(forwardVideoRequests(epicVideoHosts, () => ({ request: http.request, host: "127.0.0.1", port: cdnPort })));
  const server = http.createServer(app);
  const port = await listen(server);
  const fetchAs = (changelist, path) => new Promise((resolve, reject) => {
    http.get({ host: "127.0.0.1", port, path, headers: { Host: "fortnite-vod.akamaized.net", "User-Agent": `FortniteGame/++Fortnite+Release-13.40-CL-${changelist} Windows/10` } }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => resolve(Buffer.concat(chunks)));
    }).on("error", reject);
  });
  const blurl = async (changelist, vuid) => JSON.parse(zlib.inflateSync((await fetchAs(changelist, `http://fortnite-vod.akamaized.net/${vuid}/master.blurl`)).subarray(8)).toString("utf8"));
  try {
    const station = await blurl("14113327", "DGeVaWdcXtfpbAaP");
    assert.deepEqual(station, { partysync: true, audioonly: true, duration: 3281.565344, playlists: [{ type: "master", language: "en",
      url: "http://fortnite-vod.akamaized.net/fTpbbVJbTHfGrFnH/master_en_v2.m3u8?core=audioonly" }] });
    assert.deepEqual(await blurl("14211474", "DGeVaWdcXtfpbAaP"), station, "14.00 has the same station");
    const master = (await fetchAs("14113327", station.playlists[0].url)).toString();
    assert.equal(asked.at(-1), "/fTpbbVJbTHfGrFnH/master_en_v2.m3u8");
    assert.equal(master, stage.split("\n").filter((line) => line && !/BFRAMES|RESOLUTION|en_3/.test(line)).join("\n") + "\n");
    // The stage itself, another station, and another build.
    assert.equal((await blurl("14113327", "fTpbbVJbTHfGrFnH")).partysync, false);
    assert.equal((await fetchAs("14113327", "http://fortnite-vod.akamaized.net/fTpbbVJbTHfGrFnH/master_en_v2.m3u8")).toString(), stage);
    assert.match((await blurl("14113327", "GEviYjIhzVVzJufW")).playlists[0].url, /GEviYjIhzVVzJufW\/master_en_v2\.m3u8$/);
    assert.match((await blurl("13884634", "DGeVaWdcXtfpbAaP")).playlists[0].url, /DGeVaWdcXtfpbAaP\/master_en_v2\.m3u8$/);
  } finally {
    server.close();
    cdn.close();
  }
});

test("13.40's Radio Yonder and Power Play name their older streams while the setting is on and the CDN has them", async () => {
  const older = "/GEviYjIhzVVzJufW/master_en_US.m3u8";
  const files = new Map([
    [older, "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1,CODECS=\"mp4a.40.2\"\nv/en.m3u8\n"],
    ["/GEviYjIhzVVzJufW/v/en.m3u8", "#EXTM3U\n#EXTINF:4.5,\na.m4s\n#EXTINF:2.25,\nb.m4s\n#EXT-X-ENDLIST\n"],
    ["/PcQCHxHkBsmjSneR/master_en_US.m3u8", "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\nv/en.m3u8\n"],
    ["/PcQCHxHkBsmjSneR/v/en.m3u8", "#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI=\"k\"\n#EXTINF:4,\na.m4s\n"]
  ]);
  const pack = (value) => {
    const json = Buffer.from(JSON.stringify(value));
    const header = Buffer.alloc(8);
    header.write("blul", 0, "latin1");
    header.writeUInt32BE(json.length, 4);
    return Buffer.concat([header, zlib.deflateSync(json)]);
  };
  const own = pack({ ucp: "a", playlists: [{ type: "main", url: "https://fortnite-vod.akamaized.net/x/main.mpd" }] });
  const asItIs = blurlOverHttp(own, "fortnite-vod.akamaized.net");
  const asked = [];
  const cdn = http.createServer((req, res) => {
    asked.push(req.url);
    if (req.url.endsWith(".blurl")) return res.end(own);
    if (!files.has(req.url)) return res.writeHead(404).end();
    res.end(files.get(req.url));
  });
  const cdnPort = await listen(cdn);
  let on = true;
  const app = express();
  app.use(forwardVideoRequests(epicVideoHosts, () => ({ request: http.request, host: "127.0.0.1", port: cdnPort }), { olderStreams: () => on }));
  const server = http.createServer(app);
  const port = await listen(server);
  const blurl = (vuid, changelist = "14113327") => new Promise((resolve, reject) => {
    http.get({ host: "127.0.0.1", port, path: `http://fortnite-vod.akamaized.net/${vuid}/master.blurl`,
      headers: { Host: "fortnite-vod.akamaized.net", "User-Agent": `FortniteGame/++Fortnite+Release-13.40-CL-${changelist} Windows/10` } }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => resolve(Buffer.concat(chunks)));
    }).on("error", reject);
  });
  try {
    assert.deepEqual(JSON.parse(zlib.inflateSync((await blurl("GEviYjIhzVVzJufW")).subarray(8)).toString("utf8")), { ucp: "a", audioonly: true, partysync: true, duration: 6.75,
      playlists: [{ type: "master", language: "en", url: `http://fortnite-vod.akamaized.net${older}` }] });
    assert.ok(asked.every((url) => /\.(m3u8|blurl)$/.test(url)), "the sound itself isn't read");
    // As the CDN has it: encrypted, gone, another build, a station without an older stream, and switched off.
    assert.deepEqual(await blurl("PcQCHxHkBsmjSneR"), asItIs);
    assert.deepEqual(await blurl("GEviYjIhzVVzJufW", "13884634"), asItIs);
    assert.deepEqual(await blurl("BXrDueZkosvNvxtx"), asItIs);
    on = false;
    assert.deepEqual(await blurl("GEviYjIhzVVzJufW"), asItIs);
    on = true;
    files.clear();
    const said = () => recentLogs(0, 5000).filter(({ category, message }) => category === "radio" && message.includes("GEviYjIhzVVzJufW")).length;
    assert.deepEqual(await blurl("GEviYjIhzVVzJufW"), asItIs);
    assert.deepEqual(await blurl("GEviYjIhzVVzJufW"), asItIs);
    assert.equal(said(), 1);
  } finally {
    server.close();
    cdn.close();
  }
});

// The whole backend, asked as the game asks: absolute-form http:// through the -httpproxy, with the User-Agent 13.40's media
// player sets, which names no build.
test("13.40's car radio through the backend: each station's blurl, master and variant playlists", async () => {
  const pack = (value) => {
    const json = Buffer.from(JSON.stringify(value));
    const header = Buffer.alloc(8);
    header.write("blul", 0, "latin1");
    header.writeUInt32BE(json.length, 4);
    return Buffer.concat([header, zlib.deflateSync(json)]);
  };
  const master = "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1,CODECS=\"mp4a.40.2\"\nv/en.m3u8\n";
  const variant = "#EXTM3U\n#EXTINF:4.5,\na.m4s\n#EXT-X-ENDLIST\n";
  // The CDN's own answers: HLS for the stage and 12.00's trailer, DASH for the stations.
  const hls = ["fTpbbVJbTHfGrFnH", "zVEuFPigBeWeAVTu", "KqnBrvsHnfYFXrvo"];
  const older = ["GEviYjIhzVVzJufW", "PcQCHxHkBsmjSneR"];
  const cdn = http.createServer((req, res) => {
    const [, vuid, ...file] = req.url.split("/");
    const name = file.join("/");
    if (name === "master.blurl") {
      return res.end(pack({ playlists: [{ type: "master", language: "en", url: `https://fortnite-vod.akamaized.net/${vuid}/master.${hls.includes(vuid) ? "m3u8" : "mpd"}` }] }));
    }
    if (name === (hls.includes(vuid) ? "master.m3u8" : older.includes(vuid) ? "master_en_US.m3u8" : null)) return res.end(master);
    if (name === "v/en.m3u8") return res.end(variant);
    res.writeHead(404).end();
  });
  const cdnPort = await listen(cdn);
  const backend = await startBackend({ videoUpstream: () => ({ request: http.request, host: "127.0.0.1", port: cdnPort }) });
  const fetch = (url, agent = "X-UnrealEngine-Agent") => new Promise((resolve, reject) => {
    http.get({ host: "127.0.0.1", port: backend.port, path: url, headers: { Host: new URL(url).host, "User-Agent": agent } }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => resolve({ status: response.statusCode, body: Buffer.concat(chunks) }));
    }).on("error", reject);
  });
  const playlist = async (vuid, agent) => {
    const { status, body } = await fetch(`http://fortnite-vod.akamaized.net/${vuid}/master.blurl`, agent);
    assert.equal(status, 200, vuid);
    return JSON.parse(zlib.inflateSync(body.subarray(8)).toString("utf8")).playlists[0].url;
  };
  const plays = async (vuid) => {
    const url = await playlist(vuid);
    const answer = await fetch(url);
    assert.equal(answer.status, 200, url);
    const next = new URL(answer.body.toString().split("\n").find((line) => line && !line.startsWith("#")), url).href;
    assert.equal((await fetch(next)).body.toString(), variant, next);
    return url;
  };
  const cdnUrl = "http://fortnite-vod.akamaized.net";
  const agentOf = (version, changelist) => `Fortnite/++Fortnite+Release-${version}-CL-${changelist} Windows/10.0.19045.1.768.64bit`;
  const asks = (version, changelist) => send({ host: "127.0.0.1", port: backend.port, path: "/lightswitch/api/service/bulk/status", headers: { "User-Agent": agentOf(version, changelist) } });
  const switchTo = (on) => post(backend.port, "/admin/api/settings", undefined, { radioOlderStreams: on });
  try {
    // Another build's client: the stations as the CDN has them, and its own videos.
    await asks("12.00", "11556442");
    assert.equal(await playlist("DGeVaWdcXtfpbAaP"), `${cdnUrl}/DGeVaWdcXtfpbAaP/master.mpd`);
    assert.equal(await playlist("GEviYjIhzVVzJufW"), `${cdnUrl}/GEviYjIhzVVzJufW/master.mpd`);
    assert.equal(await plays("KqnBrvsHnfYFXrvo"), `${cdnUrl}/KqnBrvsHnfYFXrvo/master.m3u8`);

    // 13.40's, with a 12.00 game server naming its build after it.
    await asks("13.40", "14113327");
    await asks("12.00", "11556442");
    assert.equal(await plays("DGeVaWdcXtfpbAaP"), `${cdnUrl}/fTpbbVJbTHfGrFnH/master.m3u8?core=audioonly`);
    assert.equal(await plays("GEviYjIhzVVzJufW"), `${cdnUrl}/GEviYjIhzVVzJufW/master_en_US.m3u8`);
    assert.equal(await plays("PcQCHxHkBsmjSneR"), `${cdnUrl}/PcQCHxHkBsmjSneR/master_en_US.m3u8`);
    assert.equal(await playlist("BXrDueZkosvNvxtx"), `${cdnUrl}/BXrDueZkosvNvxtx/master.mpd`, "Beat Box has no older stream");
    for (const stage of ["fTpbbVJbTHfGrFnH", "zVEuFPigBeWeAVTu"]) assert.equal(await plays(stage), `${cdnUrl}/${stage}/master.m3u8`);
    // A request that does name its build has that one's answer.
    assert.equal(await playlist("DGeVaWdcXtfpbAaP", agentOf("12.00", "11556442")), `${cdnUrl}/DGeVaWdcXtfpbAaP/master.mpd`);

    // Epic's other CDN, which 15.00 on asks too: CoreRedirect sends it to the backend's own address, and the -httpproxy carries that in absolute form.
    const redirected = `http://127.0.0.1:${backend.port}/GEviYjIhzVVzJufW/master.blurl`;
    assert.equal((await fetch(redirected)).status, 404, "no build that asks it");
    await asks("15.10", "15014719");
    const { body } = await fetch(redirected);
    assert.equal(JSON.parse(zlib.inflateSync(body.subarray(8)).toString("utf8")).playlists[0].url, `${cdnUrl}/GEviYjIhzVVzJufW/master_en_US.m3u8`);

    await switchTo(false);
    assert.equal(await playlist("GEviYjIhzVVzJufW"), `${cdnUrl}/GEviYjIhzVVzJufW/master.mpd`);
    assert.equal(await plays("DGeVaWdcXtfpbAaP"), `${cdnUrl}/fTpbbVJbTHfGrFnH/master.m3u8?core=audioonly`);
  } finally {
    backend.close();
    cdn.close();
  }
});

test("the admin panel's car radio switch is on by default and kept", async () => {
  const backend = await startBackend();
  try {
    const setting = async () => (await get(backend.port, "/admin/api/settings")).body.radioOlderStreams;
    assert.equal(await setting(), true);
    assert.equal((await post(backend.port, "/admin/api/settings", undefined, { radioOlderStreams: false })).status, 200);
    assert.equal(await setting(), false);
  } finally {
    backend.close();
  }
});

test("a picture host the admin panel sets is tunnelled from then on, and no longer once reset", async () => {
  const backend = await startBackend();
  try {
    const admin = (body) => post(backend.port, "/admin/api/news", undefined, body);
    assert.equal((await admin({ playlistImages: { Playlist_DefaultSolo: "https://pics.example.com/solo.png" } })).status, 200);
    const settingsHas = async () => (await get(backend.port, "/admin/api/news")).body.playlistImages
      .find((mode) => mode.playlistName === "Playlist_DefaultSolo").custom;
    assert.equal(await settingsHas(), "https://pics.example.com/solo.png");
    // On the list: the backend passes the CONNECT on to the site (pics.example.com doesn't exist, so a 502), not to its routes.
    const passed = net.connect(backend.port, "127.0.0.1", () => passed.write("CONNECT pics.example.com:443 HTTP/1.1\r\nHost: pics.example.com:443\r\n\r\n"));
    let answer = "";
    passed.on("data", (data) => (answer += data));
    await once(passed, "close");
    assert.match(answer, /^HTTP\/1\.1 502 /);
    assert.equal((await admin({ playlistImages: { Playlist_DefaultSolo: null } })).status, 200);
    // Off the list again: the backend answers the CONNECT itself.
    const tunnel = await openTunnel(backend.port, "pics.example.com");
    assert.equal(tunnel.authorized, false, "the backend's own self-signed certificate");
    const response = await send({ createConnection: () => tunnel, path: "/solo.png", headers: { Host: "pics.example.com", "User-Agent": v41Agent } });
    assert.equal(response.status, 404, "the backend's routes answer");
  } finally {
    backend.close();
  }
});

test("15.00's request to the Quicksilver CDN, which reaches the backend's own host, is answered as the video CDN's (CoreV2 #1245)", async () => {
  const vuid = "wmrRlrlseRakAmMe";
  const asked = [];
  const json = JSON.stringify({ playlists: [{ type: "master", language: "en", url: `https://fortnite-vod.akamaized.net/${vuid}/master_en.m3u8` }] });
  const header = Buffer.from("blul\0\0\0\0", "latin1");
  header.writeUInt32BE(Buffer.byteLength(json), 4);
  const cdn = http.createServer((req, res) => {
    asked.push(`${req.headers.host}${req.url}`);
    res.end(Buffer.concat([header, zlib.deflateSync(Buffer.from(json))]));
  });
  const cdnPort = await listen(cdn);
  const app = express();
  let builds = ["14835335"];
  app.use(forwardVideoRequests(epicVideoHosts, () => ({ request: http.request, host: "127.0.0.1", port: cdnPort }), { buildsOf: () => builds }));
  app.use((req, res) => res.status(404).end("backend"));
  const server = http.createServer(app);
  const port = await listen(server);
  const fetchRaw = (path, host = "127.0.0.1:5595") => new Promise((resolve, reject) => {
    http.get({ host: "127.0.0.1", port, path, headers: { Host: host, "User-Agent": "X-UnrealEngine-Agent" } }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => resolve({ status: response.statusCode, body: Buffer.concat(chunks) }));
    }).on("error", reject);
  });
  try {
    const answer = await fetchRaw(`/${vuid}/master.blurl`);
    assert.equal(answer.status, 200);
    assert.equal(JSON.parse(zlib.inflateSync(answer.body.subarray(8))).playlists[0].url, `http://fortnite-vod.akamaized.net/${vuid}/master_en.m3u8`);
    assert.deepEqual(asked, [`fortnite-vod.akamaized.net/${vuid}/master.blurl`]);
    // 16.00's Battle Pass trailer has an id of 18.
    assert.equal((await fetchRaw("/Lt54JatLSVwSUDtwdT/master.blurl")).status, 200);
    assert.equal(asked.pop(), "fortnite-vod.akamaized.net/Lt54JatLSVwSUDtwdT/master.blurl");
    // Nothing else is fetched for a caller: another file, a malformed id, another site, a query.
    for (const path of [`/${vuid}/master.json`, "/x/master.blurl", `/${"a".repeat(65)}/master.blurl`, "/Lt54JatLSVw-UDtwdT/master.blurl", `/${vuid}/../master.blurl`, `/a/${vuid}/master.blurl`, `/${vuid}/master.blurl?a=b`, `http://example.com/${vuid}/master.blurl`]) {
      assert.equal((await fetchRaw(path)).body.toString(), "backend", path);
    }
    // Earlier builds, and a caller whose build isn't known.
    for (const other of [["14786821"], [], ["unknown"]]) {
      builds = other;
      assert.equal((await fetchRaw(`/${vuid}/master.blurl`)).status, 404);
    }
    assert.equal(asked.length, 1);
  } finally {
    server.close();
    cdn.close();
  }
});
