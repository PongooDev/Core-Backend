import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import { join } from "node:path";
import { pipeline } from "node:stream";
import tls from "node:tls";
import zlib from "node:zlib";
import selfsigned from "selfsigned";
import { getBuild } from "./builds/detect.js";
import { log } from "./log.js";
import { isLocalTarget } from "./network.js";
import { epicImageHosts, epicVideoHosts, imageHostOf } from "./services/content/imagehosts.js";
import { loopLength, loopStream } from "./services/content/videoloop.js";
import { audioOnlyMaster, audioOnlyQuery, firstVariant, olderStream, playlistSeconds, stationBlurl, stationProgramme } from "./services/content/radiostations.js";

// The lookup for a name an admin gave (a picture's or a video's address, imagehosts.js): one that leads to this PC or its
// network is refused here, as its IP is when it is written out. resolve: tests give their own.
export const publicLookup = (hostname, options, callback, resolve = dns.lookup) => resolve(hostname, { ...options, all: true }, (error, addresses) => {
  if (error) return callback(error);
  const open = addresses.filter(({ address }) => !isLocalTarget(address));
  if (open.length === 0) return callback(Object.assign(new Error(`${hostname} is on this network`), { code: "EACCES" }));
  return options.all ? callback(null, open) : callback(null, open[0].address, open[0].family);
});

// The lookup for a host the proxy passes a request on to: Epic's own keep the plain one, whatever a router or DNS filter
// answers for them; every other is an address an admin gave.
const epicHosts = new Set([...epicImageHosts, ...epicVideoHosts]);
export const lookupOf = (host) => (epicHosts.has(host.toLowerCase().replace(/\.$/, "")) ? dns.lookup : publicLookup);

// Why the game can't play the .mp4 at this address, or null. Its player reads the file's index with one plain request and every
// part of the video with a range request, which it takes only as a 206 with a Content-Range ("Did not receive
// HTTP 206 for range request"): from a site that sends the whole file instead, a screen stays dark and starts over every 20
// seconds (PongooDev/CoreV2#1162). A site this PC can't ask just now is left to the players' games. ask: tests give their own.
export async function videoAddressProblem(address, ask = askForPart) {
  const inFolder = "Put the file in the videos folder instead";
  let url = new URL(address);
  for (let hop = 0; hop < 4; hop += 1) {
    const { status, contentRange, location } = await ask(url).catch(() => ({}));
    if (status === 206 && contentRange) return null;
    if (status >= 200 && status < 300) return `This site only sends a video whole, and the game asks for it in parts. ${inFolder}`;
    if (status >= 400 && status < 500 && status !== 429) return `This site answers ${status} when it is asked for the video. ${inFolder}`;
    if (!(status >= 300 && status < 400) || !location || !URL.canParse(location, url)) return null;
    const next = new URL(location, url);
    // The game's player follows it, to another site too (14.60 0x54258C0, CURLOPT_FOLLOWLOCATION). This backend asks no local address.
    if (!imageHostOf(next.href)) return null;
    url = next;
  }
  return "This address only leads on to other addresses";
}

// Whether Epic's CDN has the video: true, false, or null when it can't be asked just now.
export const epicVideoThere = (id, upstream = (hostname) => ({ request: https.request, host: hostname, port: 443 })) => new Promise((resolve) => {
  const [hostname] = epicVideoHosts;
  const { request, host, port } = upstream(hostname);
  request({ host, port, path: `/${id}/master.blurl`, headers: { Host: hostname }, agent: false, signal: AbortSignal.timeout(10_000) }, (response) => {
    const { statusCode: status } = response;
    response.destroy();
    resolve(status === 200 ? true : status === 404 || status === 403 ? false : null);
  }).on("error", () => resolve(null)).end();
});

const askForPart = (url) => new Promise((resolve, reject) => {
  const request = (url.protocol === "https:" ? https : http).get(url, { agent: false, lookup: publicLookup, signal: AbortSignal.timeout(10_000),
    headers: { Range: "bytes=1-16", "User-Agent": "Mozilla/5.0", "Accept-Encoding": "identity" } }, (response) => {
    resolve({ status: response.statusCode, contentRange: response.headers["content-range"], location: response.headers.location });
    response.destroy();
  });
  request.on("error", reject);
});

// isImageHost(target): whether a CONNECT target or an absolute-form request's "host:port" is a picture host that is
// tunnelled or forwarded to the real site (services/content/imagehosts.js, Core-Backend #260). Every other host is the
// backend's own, as before.
// maxCertificates: how many hosts' certificates are kept, the ones used last (a game asks for some twenty hosts).
export async function enableProxy(server, isImageHost = () => false, { maxCertificates = 200 } = {}) {
  const base = await selfsigned.generate([{ name: "commonName", value: "Core-Backend" }], { algorithm: "sha256" });
  const keyPair = { privateKey: base.private, publicKey: base.public };
  const contexts = new Map();

  function contextFor(host) {
    let context = contexts.get(host);
    if (context) {
      contexts.delete(host);
    } else {
      const pems = selfsigned.generate([{ name: "commonName", value: host }], { algorithm: "sha256", keyPair });
      context = pems.then(({ cert }) => tls.createSecureContext({ key: keyPair.privateKey, cert }));
      context.catch(() => contexts.delete(host)); // made again next time
      if (contexts.size >= maxCertificates) contexts.delete(contexts.keys().next().value);
    }
    contexts.set(host, context); // the last used last
    return context;
  }

  server.on("connect", (req, socket, head) => {
    socket.on("error", () => socket.destroy());
    connect(req, socket, head).catch((error) => {
      log("Network", `Closing a proxy connection: ${error.message}`);
      socket.destroy();
    });
  });

  async function connect(req, socket, head) {
    if (isImageHost(req.url)) {
      tunnel(req.url, socket, head);
      return;
    }
    const secureContext = await contextFor(req.url.replace(/:\d+$/, ""));

    socket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
    if (head.length) socket.unshift(head);
    socket.once("data", (chunk) => {
      socket.pause();
      socket.unshift(chunk);
      if (chunk[0] === 0x16) return acceptTls();
      // Not a ClientHello: a plain ws:// connection. From UE 4.24 (12.00) FLwsWebSocketsManager::InitWebSockets
      // (0xffff80089313dbd0) gives libwebsockets FHttpModule's proxy as http_proxy_address, and libwebsockets
      // tunnels every connection through CONNECT, the matchmaking service's ws:// one too (Core-Backend #504).
      socket.httpProxyTunnel = req.url;
      server.emit("connection", socket);
      process.nextTick(() => socket.resume());
    });

    function acceptTls() {
      const tlsSocket = new tls.TLSSocket(socket, { isServer: true, secureContext });
      // What its requests came through (network.js viaHttpProxy): the host the game asked to reach, not this backend.
      tlsSocket.httpProxyTunnel = req.url;
      tlsSocket.on("error", () => socket.destroy());
      server.emit("connection", tlsSocket);
    }
  }
}

// A CONNECT to a picture host: a plain TCP tunnel to the real site, so the game gets its own picture and certificate.
function tunnel(target, socket, head) {
  const separator = target.lastIndexOf(":");
  const host = target.slice(0, separator).replace(/^\[(.*)\]$/, "$1");
  const upstream = net.connect({ host, port: Number(target.slice(separator + 1)), lookup: lookupOf(host) });
  // The sites of the admin's own pictures and videos: whether a game asked for one, and whether it was reached.
  const own = !epicHosts.has(host.toLowerCase().replace(/\.$/, ""));
  if (own) log("Proxy", `A game connects to ${target}`);
  upstream.setTimeout(30_000, () => upstream.destroy());
  upstream.once("connect", () => {
    upstream.setTimeout(0);
    socket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
    if (head.length) upstream.write(head);
    upstream.pipe(socket);
    socket.pipe(upstream);
  });
  upstream.on("error", (error) => {
    if (own) log("Proxy", `${target}: ${error.code ?? error.message}`);
    if (!socket.destroyed && socket.bytesWritten === 0) socket.end("HTTP/1.1 502 Bad Gateway\r\nContent-Length: 0\r\n\r\n");
    else socket.destroy();
  });
  socket.on("close", () => upstream.destroy());
}

const forwardedHeaders = ["accept", "accept-encoding", "user-agent", "if-none-match", "if-modified-since", "range"];
const returnedHeaders = ["content-type", "content-length", "content-encoding", "etag", "last-modified", "cache-control", "expires",
  "accept-ranges", "content-range"];

// An absolute-form GET or HEAD for a plain http:// picture on a picture host (isImageHost): fetched from the real site and
// passed back. Anything else goes on to originForm and the backend's routes.
export function forwardImageRequests(isImageHost = () => false) {
  return (req, res, next) => {
    if (!req.url.startsWith("http://") || (req.method !== "GET" && req.method !== "HEAD")) return next();
    let url;
    try {
      url = new URL(req.url);
    } catch {
      return next();
    }
    const port = url.port || "80";
    if (!isImageHost(`${url.hostname}:${port}`)) return next();
    relay(http.request, { host: url.hostname.replace(/^\[(.*)\]$/, "$1"), port: Number(port), path: url.pathname + url.search, hostHeader: url.host, lookup: lookupOf(url.hostname) },
      req, res);
  };
}

// A video of the host's that repeats (services/content/videoloop.js), with the one range the game's player asks for.
function sendLoop(file, loop, req, res) {
  const length = loopLength(loop);
  res.set({ "Content-Type": "video/mp4", "Accept-Ranges": "bytes" });
  const range = req.headers.range ? req.range(length) : undefined;
  if (range === -1) return res.status(416).set("Content-Range", `bytes */${length}`).end();
  const { start, end } = Array.isArray(range) && range.type === "bytes" && range.length === 1 ? range[0] : { start: 0, end: length - 1 };
  if (Array.isArray(range) && range.type === "bytes" && range.length === 1) res.status(206).set("Content-Range", `bytes ${start}-${end}/${length}`);
  res.set("Content-Length", String(end - start + 1));
  if (req.method === "HEAD") return res.end();
  // A player that leaves mid-way ends the stream too.
  pipeline(loopStream(file, loop, start, end), res, () => {});
}

const firstQuicksilverBuild = 14835335;
// A video's id has 16 letters and digits up to 15.50; 16.00's (CL-15685441) Battle Pass trailer has 18 (Lt54JatLSVwSUDtwdT), and its two 404s
// kept the lobby white for three seconds. So any length an id may have, and nothing but letters and digits.
const quicksilverBlurl = /^\/[A-Za-z0-9]{8,64}\/master\.blurl$/;

// A GET or HEAD that reached the backend straight, with Host naming Epic's video CDN (services/content/imagehosts.js
// epicVideoHosts, Core-Backend #494): a client whose CDN requests come to the backend without the -httpproxy's CONNECT
// (11.21's master.blurl arrived as Host: fortnite-vod.akamaized.net:5595). Fetched from Epic's CDN over https and passed
// back, as the tunnel would have. upstream(hostname): where to fetch it (tests point it at a local site). buildsOf(req): the
// builds it may come from; it sees every request, as the videos' own name none (builds/detect.js createClientBuilds).
// The same for the absolute-form http:// request the -httpproxy carries as is: 12.00's (CL-11556442) season trailer asks
// for http://fortnite-vod.akamaized.net/<vuid>/master.blurl that way (its "Requesting BLURL video playlists from :
// http://..."), and its playlists' https:// segments then come through the tunnel.
// 15.00 (CL-14835335) asks Epic's Quicksilver CDN first (https://cdn-0001.qstv.on.epicgames.com, the second host of its built-in list 0x2736ED0),
// three times before fortnite-vod. That is an Epic host, so CoreRedirect sends the request to the backend's own address, and its 404s kept the
// lobby's trailer black for 7 seconds. Both CDNs have the same master.blurl, so a well-formed one asked for here by such a build is answered as
// fortnite-vod's (quicksilverBlurl). Earlier builds' stay a 404. The -httpproxy carries that redirected request as it carries any http:// one, in
// absolute form with the backend's own address (told by its port): 15.10's (CL-15014719) car radio asked this CDN for every second try and got the routes' 404.
// partyRoyale: { show(vuid, builds, backend), file(path) }, the videos the admin panel set: Party Royale's screens and
// Creative's TV (services/content/partyroyale.js, creativevideos.js). backendOf(req): the address the client reaches this backend at, which
// sees every request too. A file of the host's is named there: the game asks for the blurl through the -httpproxy, but its player opens
// what the blurl names with a libcurl of its own that has no proxy (14.60 0x54258C0), so a name on the CDN's host went to the
// CDN itself, which answers 403 (PongooDev/CoreV2#1162).
export function forwardVideoRequests(videoHosts = [], upstream = (hostname) => ({ request: https.request, host: hostname, port: 443 }), { olderStreams = () => true, buildsOf = (req) => [getBuild(req)], partyRoyale = null, backendOf = (req) => req.headers.host } = {}) {
  const hosts = new Set(videoHosts.map((host) => host.toLowerCase()));
  return (req, res, next) => {
    const builds = buildsOf(req);
    const backend = backendOf(req);
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    let hostname;
    let path = req.url;
    let ownAddress = true;
    if (req.url.startsWith("/")) {
      hostname = String(req.headers.host ?? "").toLowerCase().replace(/:\d{1,5}$/, "").replace(/\.$/, "");
    } else {
      let url;
      try {
        url = new URL(req.url);
      } catch {
        return next();
      }
      if (url.protocol !== "http:") return next();
      hostname = url.hostname.toLowerCase().replace(/\.$/, "");
      path = url.pathname + url.search;
      ownAddress = Number(url.port || 80) === req.socket.localPort;
    }
    const [file, query] = path.split("?");
    const own = partyRoyale?.file(file);
    if (own === null) {
      // Without a body the player ends with "Failed to parse mp4 ... with error 5", the end of the stream (14.60).
      log("Video", "A player asked for a file of the videos folder that is no longer chosen, is gone or can't be played: 404");
      return res.status(404).end();
    }
    if (own) {
      log("Video", `${own.name}: ${req.method} ${req.headers.range ?? "all of it"}`);
      if (own.loop) return sendLoop(join(own.root, own.name), own.loop, req, res);
      return res.sendFile(own.name, { root: own.root, headers: { "Content-Type": "video/mp4" } }, (error) => {
        if (error && !res.headersSent) res.status(404).end();
      });
    }
    if (!hosts.has(hostname)) {
      if (!ownAddress || !quicksilverBlurl.test(path) || !builds.some((build) => Number(build) >= firstQuicksilverBuild)) return next();
      [hostname] = hosts;
    }
    const target = upstream(hostname);
    const to = { host: target.host, port: target.port, path, hostHeader: hostname };
    if (/\.blurl$/i.test(file)) {
      const show = partyRoyale?.show(file.split("/")[1], builds, backend);
      // These answers never reach the request log (app.js), and a player whose screen stays black has no other sign of them.
      const answer = show?.blurl ? `the host's own video, ${new URL(show.blurl.playlists[0].url).host === backend?.toLowerCase() ? "from this backend" : "from another site"}` : show ? `the programme ${show.programme}` : "not in the admin panel's lists, asked for at Epic";
      log("Video", `${file.split("/")[1]} (${builds.join(", ") || "unknown build"}): ${answer}`);
      if (show?.blurl) {
        res.type("application/octet-stream");
        return res.send(packBlurl(JSON.stringify(show.blurl)));
      }
      if (show) return relayRewritten(target.request, { ...to, path: `/${show.programme}/master.blurl` }, req, res, (body) => blurlOverHttp(body, hostname));
      // 13.40's car radio: Party Royale's station has its main stage's programme (services/content/radiostations.js).
      const station = stationProgramme(file.split("/")[1], builds);
      if (station) {
        return relayRewritten(target.request, { ...to, path: `/${station.programme}/master.blurl` }, req, res,
          (body) => editBlurl(blurlOverHttp(body, hostname), (blurl) => stationBlurl(blurl, station.seconds)));
      }
      const asItIs = () => relayRewritten(target.request, to, req, res, (body) => blurlOverHttp(body, hostname));
      const older = olderStreams() ? olderStream(file.split("/")[1], builds) : null;
      if (!older) return asItIs();
      return olderStreamBlurl(target, hostname, older).then((blurl) => {
        if (!blurl) return asItIs();
        res.type("application/octet-stream");
        res.send(blurl);
      }).catch(next);
    }
    if (query === audioOnlyQuery) {
      return relayRewritten(target.request, { ...to, path: file }, req, res, (body) => Buffer.from(audioOnlyMaster(body.toString("utf8")), "utf8"));
    }
    relay(target.request, to, req, res);
  };
}

// A master.blurl ("blul", the JSON's length as a big-endian uint32, then the JSON zlib-compressed) names its playlists as
// https:// URLs on the CDN. The player fetches those itself, and on 12.00 (CL-11556442) every one failed: the CDN's chain
// now ends at DigiCert Global Root G3, which the build's CA bundle lacks (libCurl error 60, "Peer certificate cannot be
// authenticated with given CA certificates"), and the CDN refuses plain http (403). So the blurl passed back names them as
// http:// on the same host: the player's requests then come to the backend through the -httpproxy, as the blurl's did, and
// forwardVideoRequests fetches them from the CDN over https.
// Some blurls name Epic's Quicksilver CDN instead (cdn-0001.qstv.on.epicgames.com, [OnlineSubsystemMcp.OnlineQuicksilverMcp]):
// the Creative TV device's default stream uMgMeHviftMSnWav on 12.41 (CoreV2 #1154). That is an Epic host, so Core's HTTP
// redirect sent its master playlist to the backend without its host name, the backend's routes answered 404, and the
// player logged "HLS parser returned error 8". Those playlists are named on the blurl's own host too, where the CDN
// serves the same files under the same paths (checked 2026-12-15: master_en.m3u8, a variant playlist, its init segment
// and a media segment byte-identical on both names), so they go the same way as the CDN's own.
const quicksilverCdn = /https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.qstv\.on\.epicgames\.com\//gi;

export function blurlOverHttp(body, hostname) {
  return editBlurlText(body, (text) => text.split(`https://${hostname}/`).join(`http://${hostname}/`).replace(quicksilverCdn, `http://${hostname}/`));
}

const editBlurl = (body, edit) => editBlurlText(body, (text) => JSON.stringify(edit(JSON.parse(text))));

// A radio station's blurl naming its older playlists, or null (one log line) when the CDN no longer gives them. Nothing of
// them is kept: the playlists are read for the station's length and that they aren't encrypted, the sound isn't read.
const olderStreamsGone = new Set();
async function olderStreamBlurl(target, hostname, { station, master }) {
  const read = (path) => new Promise((resolve) => {
    const upstream = target.request({ host: target.host, port: target.port, method: "GET", path, headers: { host: hostname }, timeout: 10_000 }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => resolve(response.statusCode === 200 ? Buffer.concat(chunks) : Buffer.alloc(0)));
      response.on("error", () => resolve(Buffer.alloc(0)));
    });
    upstream.on("timeout", () => upstream.destroy(new Error("timeout")));
    upstream.on("error", () => resolve(Buffer.alloc(0)));
    upstream.end();
  });
  const variant = firstVariant(await read(`/${station}/${master}`));
  const seconds = variant ? playlistSeconds(await read(`/${station}/${variant}`)) : null;
  // The station's own ucp ("a": licensed audio) stays: with licensed audio off in the player's settings the parser keeps it
  // (13.40 0x2563520, +0x168) and the radio plays the fallback station instead (0x12B8920).
  let own = null;
  editBlurlText(await read(`/${station}/master.blurl`), (text) => {
    own = JSON.parse(text);
    return text;
  });
  if (seconds === null || !own) {
    if (!olderStreamsGone.has(station)) log("radio", `Station ${station}: Epic's servers no longer give its older stream, so it stays silent`);
    olderStreamsGone.add(station);
    return null;
  }
  return packBlurl(JSON.stringify({ ...(own.ucp === undefined ? {} : { ucp: own.ucp }), audioonly: true, partysync: true, duration: seconds,
    playlists: [{ type: "master", language: "en", url: `http://${hostname}/${station}/${master}` }] }));
}

function editBlurlText(body, edit) {
  if (body.length < 8 || body.toString("latin1", 0, 4) !== "blul") return body;
  try {
    return packBlurl(edit(zlib.inflateSync(body.subarray(8)).toString("utf8")));
  } catch {
    return body;
  }
}

function packBlurl(text) {
  const json = Buffer.from(text, "utf8");
  const header = Buffer.alloc(8);
  header.write("blul", 0, "latin1");
  header.writeUInt32BE(json.length, 4);
  return Buffer.concat([header, zlib.deflateSync(json)]);
}

// The rewritten body is another length, uncompressed, and no longer the CDN's entity.
const rewrittenDropped = new Set(["content-length", "content-encoding", "etag"]);

function relayRewritten(request, { host, port, path, hostHeader }, req, res, rewrite) {
  const headers = Object.fromEntries(forwardedHeaders.filter((name) => name !== "accept-encoding" && name !== "range" && req.headers[name] !== undefined)
    .map((name) => [name, req.headers[name]]));
  const upstream = request({ host, port, method: req.method, path, headers: { ...headers, host: hostHeader }, timeout: 30_000 }, (response) => {
    const chunks = [];
    response.on("data", (chunk) => chunks.push(chunk));
    response.on("end", () => {
      let body = Buffer.concat(chunks);
      if (response.statusCode === 200) body = rewrite(body);
      res.status(response.statusCode ?? 502);
      for (const name of returnedHeaders) if (response.headers[name] !== undefined && !rewrittenDropped.has(name)) res.setHeader(name, response.headers[name]);
      if (req.method === "HEAD") return res.end();
      res.setHeader("content-length", body.length);
      res.end(body);
    });
    response.on("error", () => (res.headersSent ? res.destroy() : res.status(502).end()));
  });
  upstream.on("timeout", () => upstream.destroy(new Error("timeout")));
  upstream.on("error", () => (res.headersSent ? res.destroy() : res.status(502).end()));
  res.on("close", () => upstream.destroy());
  upstream.end();
}

// The request's GET or HEAD sent on to the real site, and its answer (status, the cache and content headers, body) back.
function relay(request, { host, port, path, hostHeader, lookup }, req, res) {
  const headers = Object.fromEntries(forwardedHeaders.filter((name) => req.headers[name] !== undefined).map((name) => [name, req.headers[name]]));
  const upstream = request({ host, port, method: req.method, path, headers: { ...headers, host: hostHeader }, timeout: 30_000, ...(lookup ? { lookup } : {}) }, (response) => {
    res.status(response.statusCode ?? 502);
    for (const name of returnedHeaders) if (response.headers[name] !== undefined) res.setHeader(name, response.headers[name]);
    response.pipe(res);
  });
  upstream.on("timeout", () => upstream.destroy(new Error("timeout")));
  upstream.on("error", () => (res.headersSent ? res.destroy() : res.status(502).end()));
  res.on("close", () => upstream.destroy());
  upstream.end();
}

export function originForm(req, res, next) {
  if (!req.url.startsWith("/")) {
    // OPTIONS * asks about the server itself (RFC 9110 7.1); anything else that is no URL can't be answered.
    if (req.url === "*" && req.method === "OPTIONS") return res.status(204).set("Allow", "GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS").end();
    if (!URL.canParse(req.url)) return res.status(400).end();
    // A request the -httpproxy carried as is (network.js viaHttpProxy): its Host is the name the game asked for.
    req.viaHttpProxy = true;
    const url = new URL(req.url);
    req.url = url.pathname + url.search;
    req.originalUrl = req.url;
  }
  next();
}
