import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { readJson, writeJson } from "../json-file.js";
import { log } from "../log.js";
import { inSlices } from "../slices.js";

const REPORT_ID_PATTERN = /^\d+_[0-9a-f]{8}$/;

// What is kept of the reports' attachments (screenshots and client logs, some MB each) and how many reports: one player's,
// whose own oldest make room for their newest, and everyone's, past which a report is kept without its attachments, so no
// one's reports push out another's.
const reportLimits = { accountBytes: 256 * 1024 * 1024, totalBytes: 4 * 1024 * 1024 * 1024, accountReports: 1000 };

export function createReportStore(dataDir, limits = {}) {
  const { accountBytes, totalBytes, accountReports } = { ...reportLimits, ...limits };
  const dir = dataDir && path.join(dataDir, "reports");
  if (dir && !fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  // report id -> { accountId, bytes } of its attachments, the oldest first; read once, in slices (slices.js), when the
  // first report comes: the reports that come meanwhile wait for it, and one deleted meanwhile leaves it too.
  let kept = null;
  let reading = null;
  function keptReports() {
    if (reading) return reading;
    kept = new Map();
    reading = inSlices(fs.readdirSync(dir).filter((name) => REPORT_ID_PATTERN.test(name)).sort(), (id) => {
      const report = store.get(id);
      if (report) kept.set(id, { accountId: report.accountId, bytes: (report.attachments ?? []).reduce((sum, { size }) => sum + (Number(size) || 0), 0) });
    });
    reading.catch(() => { reading = null; });
    return reading;
  }
  const bytesOf = (reports) => reports.reduce((sum, [, { bytes }]) => sum + bytes, 0);

  // Room for a report with bytes of attachments; false when it is to be kept without them.
  function makeRoom(accountId, bytes) {
    const own = [...kept].filter(([, report]) => report.accountId === accountId);
    while (own.length >= accountReports) store.delete(own.shift()[0]);
    if (!bytes) return true;
    const others = bytesOf([...kept]) - bytesOf(own);
    let held = bytesOf(own);
    if (bytes > accountBytes || others + bytes > totalBytes) {
      log("Feedback", `${accountId ?? "someone"}'s report is kept without its attachments (${bytes} bytes): there is no room for them`);
      return false;
    }
    let dropped = 0;
    for (const [id, report] of own) {
      if (held + bytes <= accountBytes && others + held + bytes <= totalBytes) break;
      if (!report.bytes) continue;
      held -= report.bytes;
      dropAttachments(id);
      dropped++;
    }
    if (dropped) log("Feedback", `${accountId ?? "someone"}'s ${dropped} oldest reports with attachments lost them, for the newest's`);
    return true;
  }

  function dropAttachments(id) {
    const report = store.get(id);
    for (const { name } of report?.attachments ?? []) {
      const file = store.attachmentPath(id, name);
      if (file) fs.rmSync(file, { force: true });
    }
    if (report) writeJson(path.join(dir, id, "report.json"), { ...report, attachments: [] });
    kept.get(id).bytes = 0;
  }

  const store = {
    async add(fields, attachments = []) {
      if (dir) await keptReports();
      const accountId = fields.accountId ? String(fields.accountId) : undefined;
      if (dir && !makeRoom(accountId, attachments.reduce((sum, att) => sum + (att?.name && att.buffer ? att.buffer.length : 0), 0))) attachments = [];
      const id = `${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
      const reportDir = dir && path.join(dir, id);
      if (reportDir) fs.mkdirSync(reportDir, { recursive: true });

      const savedAttachments = [];
      const usedNames = new Set(["report.json"]);
      for (const att of attachments) {
        if (!att?.name || !att?.buffer) continue;
        let baseName = path.basename(att.name).replace(/[^a-zA-Z0-9._-]/g, "_");
        if (!baseName || baseName === "." || baseName === "..") baseName = "attachment.bin";

        const ext = path.extname(baseName);
        const stem = path.basename(baseName, ext);
        let safeName = baseName;
        let counter = 1;
        while (usedNames.has(safeName.toLowerCase())) {
          safeName = `${stem}_${counter++}${ext}`;
        }
        usedNames.add(safeName.toLowerCase());

        if (reportDir) {
          fs.writeFileSync(path.join(reportDir, safeName), att.buffer);
        }
        savedAttachments.push({
          name: safeName,
          size: att.buffer.length,
          type: att.type || "application/octet-stream"
        });
      }

      const report = {
        id,
        time: fields.time || new Date().toISOString(),
        kind: String(fields.kind ?? "usertext"),
        feedbackType: fields.feedbackType ? String(fields.feedbackType) : undefined,
        subject: String(fields.subject ?? ""),
        body: String(fields.body ?? fields.feedbackbody ?? ""),
        accountId,
        displayName: fields.displayName ? String(fields.displayName) : undefined,
        claimedAccountId: fields.claimedAccountId ? String(fields.claimedAccountId) : undefined,
        claimedDisplayName: fields.claimedDisplayName ? String(fields.claimedDisplayName) : undefined,
        email: fields.email ? String(fields.email) : undefined,
        platform: fields.platform ? String(fields.platform) : undefined,
        engineVersion: fields.engineVersion ? String(fields.engineVersion) : undefined,
        gameName: fields.gameName ? String(fields.gameName) : undefined,
        subGameName: fields.subGameName ? String(fields.subGameName) : undefined,
        gameBackend: fields.gameBackend ? String(fields.gameBackend) : undefined,
        reportedPlayer: fields.reportedPlayer ? String(fields.reportedPlayer) : undefined,
        reportedAccountId: fields.reportedAccountId ? String(fields.reportedAccountId) : undefined,
        reportedDisplayName: fields.reportedDisplayName ? String(fields.reportedDisplayName) : undefined,
        // An in-game player report's own fields (services/fortnite/feedback.js, the toxicity route).
        reason: fields.reason ? String(fields.reason) : undefined,
        gameSessionId: fields.gameSessionId ? String(fields.gameSessionId) : undefined,
        playlistName: fields.playlistName ? String(fields.playlistName) : undefined,
        competitiveEvent: fields.competitiveEvent === true || undefined,
        creativeIslandSharingLink: fields.creativeIslandSharingLink ? String(fields.creativeIslandSharingLink) : undefined,
        creativeIslandGuid: fields.creativeIslandGuid ? String(fields.creativeIslandGuid) : undefined,
        creativeIslandOwnerAccountId: fields.creativeIslandOwnerAccountId ? String(fields.creativeIslandOwnerAccountId) : undefined,
        reportedPlatform: fields.reportedPlatform ? String(fields.reportedPlatform) : undefined,
        blockRequested: fields.blockRequested === true || undefined,
        markedAsKnown: fields.markedAsKnown === true || undefined,
        attachments: savedAttachments
      };

      if (reportDir) {
        writeJson(path.join(reportDir, "report.json"), report);
        kept.set(id, { accountId, bytes: savedAttachments.reduce((sum, { size }) => sum + size, 0) });
      }
      return report;
    },

    async list() {
      if (!dir || !fs.existsSync(dir)) return [];
      const list = [];
      await inSlices(fs.readdirSync(dir, { withFileTypes: true }), (entry) => {
        if (!entry.isDirectory()) return;
        if (!REPORT_ID_PATTERN.test(entry.name)) return;
        const reportFile = path.join(dir, entry.name, "report.json");
        if (!fs.existsSync(reportFile)) return;
        try {
          const report = readJson(reportFile);
          list.push({
            id: report.id,
            time: report.time,
            kind: report.kind,
            feedbackType: report.feedbackType,
            subject: report.subject,
            bodySnippet: report.body?.slice(0, 100),
            accountId: report.accountId,
            displayName: report.displayName,
            platform: report.platform,
            subGameName: report.subGameName,
            reportedPlayer: report.reportedPlayer,
            reportedAccountId: report.reportedAccountId,
            reportedDisplayName: report.reportedDisplayName,
            reason: report.reason,
            attachmentsCount: report.attachments?.length ?? 0,
            hasScreenshot: Boolean(report.attachments?.some((a) => /\.(jpe?g|png|webp)$/i.test(a.name)))
          });
        } catch {
          // Ignore corrupted files
        }
      });
      list.sort((a, b) => String(b.time).localeCompare(String(a.time)));
      return list;
    },

    get(id) {
      if (!dir || typeof id !== "string" || !REPORT_ID_PATTERN.test(id)) return null;
      const reportFile = path.join(dir, id, "report.json");
      if (!fs.existsSync(reportFile)) return null;
      try {
        return readJson(reportFile);
      } catch {
        return null;
      }
    },

    delete(id) {
      if (!dir || typeof id !== "string" || !REPORT_ID_PATTERN.test(id)) return false;
      const reportDir = path.join(dir, id);
      if (!fs.existsSync(reportDir)) return false;
      fs.rmSync(reportDir, { recursive: true, force: true });
      kept?.delete(id);
      return true;
    },

    attachmentPath(id, filename) {
      if (!dir || typeof id !== "string" || !REPORT_ID_PATTERN.test(id) || typeof filename !== "string") return null;
      const safeFile = path.basename(filename);
      if (safeFile.toLowerCase() === "report.json") return null;
      const filePath = path.join(dir, id, safeFile);
      if (fs.existsSync(filePath)) return filePath;
      return null;
    }
  };
  return store;
}
