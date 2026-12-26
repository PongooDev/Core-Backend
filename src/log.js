import fs from "node:fs";
import path from "node:path";
import { ownBuild } from "./builds/detect.js";
import { notFound } from "./errors.js";

// The last lines logged, for the admin panel's log view (kept in memory, so they start over with the process).
const recent = [];
const keepLines = 2000;
let nextSeq = 1;

export function log(category, message) {
  const at = new Date().toISOString();
  console.log(`[${at.slice(11, 23)}] [${category}] ${message}`);
  recent.push({ seq: nextSeq++, at, category, message });
  if (recent.length > keepLines) recent.splice(0, recent.length - keepLines);
}

// Lines after seq (0 for all kept), oldest first.
export function recentLogs(after = 0, limit = 500) {
  const lines = recent.filter((line) => line.seq > after);
  return lines.slice(Math.max(0, lines.length - limit));
}

// A request's path and query for the log, without the purchase flow's exchange code (/exchange?exchangeCode=...,
// services/fortnite/purchase.js), which signs its account in until used.
export function redactUrl(url) {
  return String(url).replace(/([?&](?:exchangeCode|exchange_code)=)[^&#]*/gi, "$1<redacted>");
}

export function requestLog(req, res, next) {
  // The admin panel polls its own API; its reads would drown out the game's requests.
  if (req.method === "GET" && req.originalUrl.startsWith("/admin/api/")) return next();
  // Nor the servers' logs the launcher sends every few seconds.
  if (req.originalUrl === "/admin/api/server-logs") return next();
  // A request over https (the backend's own local https, Core-Backend #377, or the HTTPS proxy's tunnels) says so.
  const scheme = req.socket?.encrypted ? "https://" : "";
  res.on("finish", () => log("HTTP", `${res.statusCode} ${req.method} ${scheme}${req.get("host") ?? ""}${redactUrl(req.originalUrl)}`));
  next();
}

function normalizePath(urlPath) {
  return urlPath.replace(/\/[0-9a-f]{32}(?=\/|$)/gi, "/:id");
}

function describeAuth(header) {
  if (!header) return undefined;
  const [scheme, value = ""] = header.split(" ");
  if (scheme.toLowerCase() !== "basic") return scheme;
  return `${scheme} ${Buffer.from(value, "base64").toString("utf8").split(":")[0]}:<redacted>`;
}

const secretFields = ["password", "newPassword", "oldPassword", "currentPassword", "exchange_code"];

function redact(body) {
  if (!body || typeof body !== "object" || !secretFields.some((field) => field in body)) return body;
  const copy = { ...body };
  for (const field of secretFields) if (field in copy) copy[field] = "<redacted>";
  return copy;
}

// The unknown requests' files, one per build: each to this size, a body to this length, and so many builds; a request
// needs no login to be written here, and names its own build.
const maxUnknownFile = 20 * 1024 * 1024;
const maxUnknownBody = 32 * 1024;
const maxUnknownFiles = 100;

function unknownFile(dir, build) {
  const file = path.join(dir, `${build}.jsonl`);
  if (fs.existsSync(file)) return file;
  const known = /^\d{7,8}$/.test(build) && fs.readdirSync(dir).length < maxUnknownFiles;
  return known ? file : path.join(dir, "unknown.jsonl");
}

function shortened(body) {
  const text = JSON.stringify(body) ?? "";
  return text.length > maxUnknownBody ? `${text.slice(0, maxUnknownBody)}... (${text.length} characters)` : body;
}

export function recordUnknown(dataDir, req, kind = "route") {
  const dir = path.join(dataDir, "logs", "unknown");
  const build = ownBuild(req);
  const entry = {
    kind,
    time: new Date().toISOString(),
    build,
    method: req.method,
    host: req.get("host"),
    path: normalizePath(req.path),
    url: redactUrl(req.originalUrl),
    query: req.query,
    headers: {
      authorization: describeAuth(req.get("authorization")),
      contentType: req.get("content-type"),
      userAgent: req.get("user-agent")
    },
    body: shortened(redact(req.body))
  };

  fs.mkdirSync(dir, { recursive: true });
  const file = unknownFile(dir, build);
  if ((fs.statSync(file, { throwIfNoEntry: false })?.size ?? 0) >= maxUnknownFile) return;
  fs.appendFileSync(file, JSON.stringify(entry) + "\n");
}

const notFoundPage = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>404</title>
<style>body{font:16px/1.5 system-ui,sans-serif;background:#0d0d0d;color:#eee;display:grid;place-items:center;min-height:90vh;text-align:center}a{color:#4aa3ff}</style>
</head><body><main><h1>Nothing here</h1><p>This is a &#x421;ore backend. The players are at <a href="https://discord.gg/coreuni">discord.gg/coreuni</a>.</p></main></body></html>`;

export function unknownRoute(dataDir) {
  return (req, res) => {
    recordUnknown(dataDir, req);
    // A request for a web page gets one; the game's own services get Epic's error.
    if (req.method === "GET" && req.get("accept")?.includes("text/html")) return res.status(404).type("html").send(notFoundPage);
    notFound(res, req.originalUrl);
  };
}
