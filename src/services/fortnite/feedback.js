import express from "express";
import { Transform } from "node:stream";
import { requireAuth, requireOwnAccount } from "../../accounts/auth.js";
import { reportPlatform, surveyPlatform } from "../../accounts/platforms.js";
import { ownBuild, versionOf } from "../../builds/detect.js";
import { sendError } from "../../errors.js";
import { log } from "../../log.js";
import { requestAddress } from "../../network.js";

const MAX_REPORT_BYTES = 32 * 1024 * 1024; // 32 MB
const MAX_REPORT_TEXT = 64 * 1024; // the player's own text; the forms take far less
const MAX_REPORT_FIELD = 1024;
const MAX_REPORTS_PER_WINDOW = 5;
const REPORT_WINDOW_MS = 60 * 1000; // 1 minute

const recentReportsByAccount = new Map();

export function clearFeedbackRateLimits() {
  recentReportsByAccount.clear();
}

// By account, or by address for a token without one (a game that hasn't logged in).
function isRateLimited(accountId) {
  const now = Date.now();
  const windowStart = now - REPORT_WINDOW_MS;
  for (const [sender, times] of recentReportsByAccount) if (!times.some((t) => t > windowStart)) recentReportsByAccount.delete(sender);
  const timestamps = recentReportsByAccount.get(accountId) || [];
  const recent = timestamps.filter((t) => t > windowStart);
  if (recent.length >= MAX_REPORTS_PER_WINDOW) {
    recentReportsByAccount.set(accountId, recent);
    return true;
  }
  recent.push(now);
  recentReportsByAccount.set(accountId, recent);
  return false;
}

// A string field of the report as the admin panel will show it: control characters out (line breaks stay in the
// player's own text), cut to a length.
function reportText(value, max, multiline = false) {
  if (typeof value !== "string") return undefined;
  const text = value.replace(multiline ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g : /[\u0000-\u001f\u007f]/g, "").trim().slice(0, max);
  return text || undefined;
}

function createByteLimitStream(maxBytes) {
  let received = 0;
  const stream = new Transform({
    transform(chunk, encoding, callback) {
      received += chunk.length;
      if (received > maxBytes) {
        const error = new Error("Payload Too Large");
        error.statusCode = 413;
        return callback(error);
      }
      callback(null, chunk);
    }
  });
  stream.on("error", () => {});
  return stream;
}

// The front end's Send Feedback (1.7.2, sub_2CF38D0) posts a multipart form: feedbacktype, displayname, email,
// accountid, engineversion, platform, gamebackend, gamename, subgamename, subject, feedbackbody, and a screenshot
// (image/jpg), the zipped client log and the hardware survey.
export function feedbackRoutes({ tokens, reports, accounts }) {
  const router = express.Router();

  router.post("/fortnite/api/feedback/:kind", requireAuth(tokens), async (req, res) => {
    const accountId = req.session?.accountId;
    if (isRateLimited(accountId ?? requestAddress(req))) {
      req.resume();
      return res.status(429).json({ error: "Too many feedback reports. Please wait before submitting another report." });
    }

    const contentLength = Number(req.headers["content-length"]);
    if (Number.isFinite(contentLength) && contentLength > MAX_REPORT_BYTES) {
      req.resume();
      res.setHeader("Connection", "close");
      return res.status(413).json({ error: "Payload Too Large" });
    }

    let exceededLimit = false;
    try {
      const limitedStream = req.pipe(createByteLimitStream(MAX_REPORT_BYTES));
      limitedStream.on("error", (err) => {
        if (err.statusCode === 413) exceededLimit = true;
      });

      const url = `http://${req.headers.host || "localhost"}${req.originalUrl || req.url}`;
      const webReq = new Request(url, {
        method: req.method,
        headers: req.headers,
        body: limitedStream,
        duplex: "half"
      });

      const formData = await webReq.formData();
      const fields = {};
      const attachments = [];

      for (const [key, value] of formData.entries()) {
        if (typeof value === "string") {
          fields[key] = value.slice(0, key === "feedbackbody" ? MAX_REPORT_TEXT : MAX_REPORT_FIELD);
        } else if (value && typeof value === "object" && typeof value.arrayBuffer === "function") {
          const buffer = Buffer.from(await value.arrayBuffer());
          attachments.push({
            name: value.name || `${key}.bin`,
            type: value.type || "application/octet-stream",
            buffer
          });
        }
      }

      const account = accountId && accounts?.get ? accounts.get(accountId) : null;
      const displayName = account?.displayName || req.session?.displayName || accountId;

      let subject = String(fields.subject ?? "").trim();
      const feedbackType = String(fields.feedbacktype ?? "");
      const isPlayerReport = /player/i.test(feedbackType) || /^player\s*:/i.test(subject) || Boolean(fields.reportedplayer);

      let reportedPlayer = fields.reportedplayer || fields.reportedplayername || "";
      if (isPlayerReport) {
        if (!reportedPlayer) {
          reportedPlayer = subject.replace(/^player\s*:\s*/i, "").trim();
        }
        subject = reportedPlayer ? `Player: ${reportedPlayer}` : (subject ? (subject.startsWith("Player:") ? subject : `Player: ${subject}`) : "Player: (Unknown)");
      }

      let reportedAccount = null;
      if (reportedPlayer && accounts) {
        reportedAccount = accounts.findByName?.(reportedPlayer) || accounts.get?.(reportedPlayer) || null;
      }

      // The survey is the game's own word on the console: kept on the account for the reports that carry none.
      const survey = surveyPlatform(attachments);
      if (account && survey) accounts.recordPlatform?.(account, { platform: survey, sure: true });

      if (reports?.add) {
        await reports.add({
          kind: req.params.kind,
          feedbackType: fields.feedbacktype,
          subject,
          body: fields.feedbackbody,
          accountId,
          displayName,
          claimedAccountId: fields.accountid && fields.accountid !== accountId ? fields.accountid : undefined,
          claimedDisplayName: fields.displayname && fields.displayname !== displayName ? fields.displayname : undefined,
          email: fields.email,
          platform: reportPlatform(fields.platform, account, survey),
          engineVersion: fields.engineversion,
          gameName: fields.gamename,
          subGameName: fields.subgamename,
          gameBackend: fields.gamebackend,
          reportedPlayer: reportedPlayer || undefined,
          reportedAccountId: reportedAccount?.id,
          reportedDisplayName: reportedAccount?.displayName
        }, attachments);
      }
    } catch (error) {
      log("Feedback", `Failed to parse form: ${error?.message || error}`);
      req.resume();
      if (exceededLimit || error?.statusCode === 413 || error?.message?.includes("Payload Too Large")) {
        res.setHeader("Connection", "close");
        return res.status(413).json({ error: "Payload Too Large" });
      }
    }

    res.status(204).end();
  });

  // A client log the game uploads by itself: UFortMcpUtils::SubmitLogs (12.10's exe 0x...0F881380, 0x...0F881AD0 builds the
  // request; 12.00 sends it too) PUTs the gzipped log, "<name>.log.gz" (MMSError-<time>-PrimaryPlayer-FailedToConnectToMMS on
  // a failed matchmaking), to /api/feedback/log-snapshot/%s?platform=%s&machineId=%s&osId=%s&deviceId=%s as
  // application/x-gzip. Kept as a report (kind log-snapshot) with the log as its attachment; 🟡 Epic's answer isn't
  // recorded, 204 as the feedback form's.
  router.put("/fortnite/api/feedback/log-snapshot/:file", requireAuth(tokens), async (req, res) => {
    const accountId = req.session?.accountId;
    if (isRateLimited(accountId ?? requestAddress(req))) {
      req.resume();
      return res.status(429).json({ error: "Too many feedback reports. Please wait before submitting another report." });
    }
    const contentLength = Number(req.headers["content-length"]);
    if (Number.isFinite(contentLength) && contentLength > MAX_REPORT_BYTES) {
      req.resume();
      res.setHeader("Connection", "close");
      return res.status(413).json({ error: "Payload Too Large" });
    }
    const chunks = [];
    try {
      for await (const chunk of req.pipe(createByteLimitStream(MAX_REPORT_BYTES))) chunks.push(chunk);
    } catch {
      req.resume();
      res.setHeader("Connection", "close");
      return res.status(413).json({ error: "Payload Too Large" });
    }
    const buffer = Buffer.concat(chunks);
    const file = reportText(req.params.file, 128) ?? "";
    if (buffer.length && reports?.add) {
      const account = accountId && accounts?.get ? accounts.get(accountId) : null;
      await reports.add({
        kind: "log-snapshot",
        subject: file,
        accountId,
        displayName: account?.displayName || req.session?.displayName || accountId,
        platform: typeof req.query.platform === "string" ? reportPlatform(req.query.platform, account) : undefined
      }, [{ name: file || "log.gz", type: req.headers["content-type"] || "application/x-gzip", buffer }]);
      log("Feedback", `${accountId ?? "someone"} sent the log ${file} (${buffer.length} bytes)`);
    }
    res.status(204).end();
  });

  // The match's and the lobby's Report Player (UFeedbackReportPlayerBase, 12.50 0x...27C87C40) goes through
  // UFortMcpUtils::ReportPlayerToxicity (12.50 0x...2517BCE0): POST to ReportPlayerToxicityUrl, in 12.50's DefaultGame.ini
  // "/api/game/v2/toxicity/account/`accountId/report/`offenderAccountId", as the reporting player (its own MCP token),
  // Content-Type application/json, the body an FPlayerToxicityReportRequest (12.50 struct at 0x...2A9B4DB0, UStruct to
  // JSON so each name starts lower case): reason (an EPlayerReportReasons name, "Harassment"), details (the player's
  // text), gameSessionId, token (an MD5 the client makes, not kept), creativeIslandSharingLink, creativeIslandGuid,
  // creativeIslandOwnerAccountId, subGameName, playlistName, reporterPlatform ("Windows"), offenderPlatform, and the
  // booleans bIsCompetitiveEvent, bBlockUserRequested, bUserMarkedAsKnown. The client reads no body, only whether the
  // status is a success (0x...2516A930); 🟡 Epic's status isn't recorded, 204 as the feedback form's. 🟡 So aren't its
  // errors: an offender that is no account answers account_not_found, a report of oneself validation_failed.
  // 6.00 (0x...1DF8D5C8) and 7.40 (0x...E469CCB8) have ReportPlayerToxicityUrl and `offenderAccountId too; their ini
  // values and bodies weren't read, so the route is matched by its path for every build and takes whichever fields come.
  router.post("/fortnite/api/game/v2/toxicity/account/:accountId/report/:offenderAccountId", requireAuth(tokens), requireOwnAccount, async (req, res) => {
    const { accountId, offenderAccountId } = req.params;
    const reporter = accounts?.get?.(accountId);
    const offender = /^[0-9a-zA-Z_-]{1,64}$/.test(offenderAccountId) ? accounts?.get?.(offenderAccountId) : null;
    if (!reporter || !offender) {
      return sendError(res, 404, "errors.com.epicgames.account.account_not_found",
        `Sorry, we couldn't find an account for ${offenderAccountId.slice(0, 64)}`, [offenderAccountId.slice(0, 64)]);
    }
    if (offender.id === reporter.id) {
      return sendError(res, 400, "errors.com.epicgames.validation.validation_failed", "A player can't report themselves");
    }
    if (isRateLimited(accountId)) {
      return sendError(res, 429, "errors.com.epicgames.common.throttled", "Too many reports. Please wait before sending another.");
    }

    // Names read whatever their first letter's case (FJsonObjectConverter's StandardizeCase lowers it).
    const sent = new Map();
    if (req.body && typeof req.body === "object" && !Array.isArray(req.body)) {
      for (const [name, value] of Object.entries(req.body)) sent.set(name.toLowerCase(), value);
    }
    const text = (name, max = 128, multiline = false) => reportText(sent.get(name.toLowerCase()), max, multiline);
    const build = ownBuild(req);

    await reports?.add?.({
      kind: "toxicity",
      feedbackType: "Player",
      subject: `Player: ${offender.displayName}`,
      body: text("details", 4096, true),
      accountId,
      displayName: reporter.displayName,
      platform: reportPlatform(text("reporterPlatform", 32), reporter),
      engineVersion: versionOf(build) ? `${versionOf(build)} (CL-${build})` : undefined,
      subGameName: text("subGameName", 64),
      reportedPlayer: offender.displayName,
      reportedAccountId: offender.id,
      reportedDisplayName: offender.displayName,
      reason: text("reason", 64),
      gameSessionId: text("gameSessionId"),
      playlistName: text("playlistName"),
      competitiveEvent: sent.get("biscompetitiveevent") === true || undefined,
      creativeIslandSharingLink: text("creativeIslandSharingLink"),
      creativeIslandGuid: text("creativeIslandGuid"),
      creativeIslandOwnerAccountId: text("creativeIslandOwnerAccountId", 64),
      reportedPlatform: reportPlatform(text("offenderPlatform", 32), offender),
      blockRequested: sent.get("bblockuserrequested") === true || undefined,
      markedAsKnown: sent.get("busermarkedasknown") === true || undefined
    });
    log("Feedback", `${accountId} reported the player ${offender.id}`);
    res.status(204).end();
  });

  return router;
}
