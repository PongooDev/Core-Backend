import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { dedicatedServerToken, get, send, startBackend, userLogin } from "./helpers.js";
import { clearFeedbackRateLimits } from "../src/services/fortnite/feedback.js";

// 12.50's client (CL-13137020), which sends UFortMcpUtils::ReportPlayerToxicity from the Report Player screen.
const agent1250 = "Fortnite/++Fortnite+Release-12.50-CL-13137020 Windows/10.0.19041.1.256.64bit";
const route = (reporter, offender) => `/fortnite/api/game/v2/toxicity/account/${reporter}/report/${offender}`;
const report = (port, token, url, body, headers = {}) => {
  const data = Buffer.from(typeof body === "string" ? body : JSON.stringify(body));
  return send({
    host: "127.0.0.1", port, method: "POST", path: url,
    headers: { ...(token ? { Authorization: `bearer ${token}` } : {}), "Content-Type": "application/json", "Content-Length": data.length, "User-Agent": agent1250, ...headers }
  }, data);
};
const reports = async (port) => (await get(port, "/admin/api/reports")).body;

async function withBackend(run) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "core-toxicity-test-"));
  const backend = await startBackend({ dataDir });
  clearFeedbackRateLimits();
  try {
    await run(backend, dataDir);
  } finally {
    backend.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
}

// The body 12.50 builds (FPlayerToxicityReportRequest through UStructToJsonObjectString).
const body1250 = {
  reason: "Harassment",
  details: "Followed me all match\nand kept breaking my builds",
  gameSessionId: "5f1d2c7a9b3e4d6f8a0b1c2d3e4f5a6b",
  token: "0123456789abcdef0123456789abcdef",
  creativeIslandSharingLink: "",
  creativeIslandGuid: "",
  creativeIslandOwnerAccountId: "",
  subGameName: "Athena",
  playlistName: "Playlist_DefaultSquad",
  bIsCompetitiveEvent: false,
  reporterPlatform: "Windows",
  offenderPlatform: "",
  bBlockUserRequested: true,
  bUserMarkedAsKnown: false
};

test("12.50's in-game player report lands in the admin panel's report list", () => withBackend(async (backend, dataDir) => {
  const reporter = await userLogin(backend.port, "HonestPlayer");
  const offender = await userLogin(backend.port, "GrieferJones");

  const response = await report(backend.port, reporter.token, route(reporter.accountId, offender.accountId), body1250);
  assert.equal(response.status, 204);
  assert.ok(!response.body);

  const list = await reports(backend.port);
  assert.equal(list.length, 1);
  assert.deepEqual(
    [list[0].kind, list[0].feedbackType, list[0].subject, list[0].reason, list[0].accountId, list[0].displayName, list[0].reportedAccountId, list[0].reportedDisplayName, list[0].platform],
    ["toxicity", "Player", "Player: GrieferJones", "Harassment", reporter.accountId, "HonestPlayer", offender.accountId, "GrieferJones", "Windows"]);

  const detail = (await get(backend.port, `/admin/api/reports/${list[0].id}`)).body;
  assert.equal(detail.body, body1250.details);
  assert.equal(detail.gameSessionId, body1250.gameSessionId);
  assert.equal(detail.playlistName, "Playlist_DefaultSquad");
  assert.equal(detail.subGameName, "Athena");
  assert.equal(detail.engineVersion, "12.50 (CL-13137020)");
  assert.equal(detail.blockRequested, true);
  assert.equal(detail.competitiveEvent, undefined);
  assert.equal(detail.attachments.length, 0);
  // The client's token field is not kept anywhere.
  const saved = fs.readFileSync(path.join(dataDir, "reports", list[0].id, "report.json"), "utf8");
  assert.ok(!saved.includes(body1250.token));
  assert.ok(!saved.includes(reporter.token));
}));

test("A player report is only filed by its own reporter, against an account that exists", () => withBackend(async (backend) => {
  const reporter = await userLogin(backend.port, "HonestPlayer");
  const offender = await userLogin(backend.port, "GrieferJones");
  const other = await userLogin(backend.port, "Bystander");

  // No token, a bad token.
  assert.equal((await report(backend.port, null, route(reporter.accountId, offender.accountId), body1250)).status, 401);
  assert.equal((await report(backend.port, "nope", route(reporter.accountId, offender.accountId), body1250)).status, 401);
  // Another account's token can't report in the reporter's name, nor can a gameserver's.
  const spoof = await report(backend.port, other.token, route(reporter.accountId, offender.accountId), body1250);
  assert.equal(spoof.status, 403);
  assert.equal(spoof.body.errorCode, "errors.com.epicgames.common.missing_permission");
  assert.equal((await report(backend.port, await dedicatedServerToken(backend.port), route(reporter.accountId, offender.accountId), body1250)).status, 403);
  // An offender that is no account, or an id that is no id.
  const missing = await report(backend.port, reporter.token, route(reporter.accountId, "0123456789abcdef0123456789abcdef"), body1250);
  assert.equal(missing.status, 404);
  assert.equal(missing.body.errorCode, "errors.com.epicgames.account.account_not_found");
  assert.equal((await report(backend.port, reporter.token, route(reporter.accountId, "..%2F..%2Faccounts"), body1250)).status, 404);
  // Oneself.
  const self = await report(backend.port, reporter.token, route(reporter.accountId, reporter.accountId), body1250);
  assert.equal(self.status, 400);
  assert.equal(self.body.errorCode, "errors.com.epicgames.validation.validation_failed");
  // A body that isn't JSON is refused by the parser.
  assert.equal((await report(backend.port, reporter.token, route(reporter.accountId, offender.accountId), "{not json")).status, 400);

  assert.equal((await reports(backend.port)).length, 0);
}));

test("A player report's fields are cut to size and cleaned, and wrong types are dropped", () => withBackend(async (backend) => {
  const reporter = await userLogin(backend.port, "HonestPlayer");
  const offender = await userLogin(backend.port, "GrieferJones");

  const response = await report(backend.port, reporter.token, route(reporter.accountId, offender.accountId), {
    Reason: `<img src=x onerror=alert(1)>${"R".repeat(200)}`,
    Details: `line one\r\nline two\u0000\u0007${"d".repeat(10000)}`,
    gameSessionId: { $ne: null },
    playlistName: ["Playlist_DefaultSolo"],
    reporterPlatform: "Win\ndows",
    bBlockUserRequested: "true",
    bIsCompetitiveEvent: 1,
    accountId: offender.accountId,
    displayName: "SomeoneElse",
    reportedAccountId: reporter.accountId
  });
  assert.equal(response.status, 204);

  const [summary] = await reports(backend.port);
  const detail = (await get(backend.port, `/admin/api/reports/${summary.id}`)).body;
  assert.equal(detail.reason.length, 64);
  assert.ok(detail.reason.startsWith("<img src=x")); // kept as text: the panel shows it as text, never as markup
  assert.equal(detail.body.length, 4096);
  assert.ok(detail.body.startsWith("line one\r\nline two"));
  assert.ok(!/[\u0000\u0007]/.test(detail.body));
  assert.equal(detail.gameSessionId, undefined);
  assert.equal(detail.playlistName, undefined);
  assert.equal(detail.platform, "Windows");
  assert.equal(detail.blockRequested, undefined);
  assert.equal(detail.competitiveEvent, undefined);
  // The reporter and the offender are the token's and the route's, whatever the body claims.
  assert.deepEqual([detail.accountId, detail.displayName, detail.reportedAccountId], [reporter.accountId, "HonestPlayer", offender.accountId]);

  // A body over the JSON parser's limit never reaches the store.
  const huge = await report(backend.port, reporter.token, route(reporter.accountId, offender.accountId), { details: "x".repeat(300 * 1024) });
  assert.equal(huge.status, 413);
  assert.equal((await reports(backend.port)).length, 1);
}));

test("Player reports are rate limited per reporter, with the feedback form", () => withBackend(async (backend) => {
  const reporter = await userLogin(backend.port, "HonestPlayer");
  const offender = await userLogin(backend.port, "GrieferJones");
  const other = await userLogin(backend.port, "Bystander");

  for (let i = 0; i < 5; i++) {
    assert.equal((await report(backend.port, reporter.token, route(reporter.accountId, offender.accountId), body1250)).status, 204);
  }
  const limited = await report(backend.port, reporter.token, route(reporter.accountId, offender.accountId), body1250);
  assert.equal(limited.status, 429);
  assert.equal(limited.body.errorCode, "errors.com.epicgames.common.throttled");
  // Refused requests don't use the reporter's allowance up, and another reporter has its own.
  assert.equal((await report(backend.port, other.token, route(other.accountId, offender.accountId), body1250)).status, 204);
  assert.equal((await reports(backend.port)).length, 6);
}));

test("The player report route answers every build, an empty body too", () => withBackend(async (backend) => {
  const reporter = await userLogin(backend.port, "HonestPlayer");
  const offender = await userLogin(backend.port, "GrieferJones");

  const response = await report(backend.port, reporter.token, route(reporter.accountId, offender.accountId), {},
    { "User-Agent": "Fortnite/++Fortnite+Release-10.40-CL-9380822 Windows/10.0.19041.1.256.64bit" });
  assert.equal(response.status, 204);
  const [summary] = await reports(backend.port);
  const detail = (await get(backend.port, `/admin/api/reports/${summary.id}`)).body;
  assert.deepEqual([detail.engineVersion, detail.body, detail.reason, detail.subject], ["10.40 (CL-9380822)", "", undefined, "Player: GrieferJones"]);
}));
