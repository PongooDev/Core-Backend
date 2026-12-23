import fs from "node:fs";
import path from "node:path";
import express from "express";
import { sendError } from "../errors.js";
import { log } from "../log.js";
import { listBackups, restoreBackup } from "../profiletransfer/account.js";
import { ProfileTransferError, refuse } from "../profiletransfer/format.js";
import { createAdminGate } from "./local.js";

// The host's side of moving profiles (services/core/profiletransfer.js): the players' requests, each allowed or refused by
// the host, and the backups made before a profile was replaced. The admin panel's Play with friends page shows both, and
// Core-Launcher on this PC the requests.
// - GET  /admin/api/profile-transfers                       {requests}
// - POST /admin/api/profile-transfers/requests/:id/allow    {code}: needed for an account without a password (needsCode)
// - POST /admin/api/profile-transfers/requests/:id/refuse
// - GET  /admin/api/profile-transfers/backups               {backups}
// - POST /admin/api/profile-transfers/backups/:accountId/:backupId/restore   {confirm: true}
export function profileTransferAdminRoutes(context) {
  const { accounts, transferRequests, dataDir, adminAuth, settings, adminHosts } = context;
  const router = express.Router();
  const base = "/admin/api/profile-transfers";
  router.use(base, createAdminGate({ adminAuth, settings, adminHosts }));

  const requests = () => transferRequests.list().filter((request) => accounts.get(request.accountId)).map((request) => ({
    id: request.id, kind: request.kind, state: request.state, accountId: request.accountId, displayName: accounts.get(request.accountId).displayName,
    address: request.address, needsCode: !request.proven && request.state === "waiting",
    createdAt: new Date(request.createdAt).toISOString(), expiresAt: new Date(request.expiresAt).toISOString()
  }));
  const backups = () => {
    const dir = path.join(dataDir, "accounts");
    return (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter((id) => fs.existsSync(path.join(dir, id, "profile-backups")) && accounts.get(id))
      .flatMap((id) => listBackups(context, id).map((backup) => ({ ...backup, accountId: id, displayName: accounts.get(id).displayName })))
      .sort((a, b) => b.created.localeCompare(a.created));
  };
  const answer = (handler) => (req, res, next) => {
    try {
      res.json(handler(req));
    } catch (error) {
      if (!(error instanceof ProfileTransferError)) return next(error);
      sendError(res, error.status, error.errorCode, error.message);
    }
  };
  const by = (req) => (req.adminUser?.username && !req.adminUser.isLocal ? ` by ${req.adminUser.username}` : "");
  const nameOf = (accountId) => accounts.get(accountId)?.displayName ?? accountId;

  router.get(base, answer(() => ({ requests: requests() })));
  router.post(`${base}/requests/:id/allow`, answer((req) => {
    const request = transferRequests.allow(req.params.id, req.body?.code);
    log("Profile move", `${nameOf(request.accountId)}'s request was allowed${by(req)}`);
    return { requests: requests() };
  }));
  router.post(`${base}/requests/:id/refuse`, answer((req) => {
    const request = transferRequests.refuse(req.params.id);
    log("Profile move", `${nameOf(request.accountId)}'s request was refused${by(req)}`);
    return { requests: requests() };
  }));
  router.get(`${base}/backups`, answer(() => ({ backups: backups() })));
  router.post(`${base}/backups/:accountId/:backupId/restore`, answer((req) => {
    if (req.body?.confirm !== true) throw refuse(400, "confirm", "Confirm the restore");
    const account = accounts.get(req.params.accountId);
    if (!account) throw refuse(404, "backup_not_found", "That backup isn't there any more");
    restoreBackup(context, account, req.params.backupId);
    return { backups: backups() };
  }));
  return router;
}
