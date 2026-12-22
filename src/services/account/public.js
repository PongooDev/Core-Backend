import express from "express";
import { requireAuth } from "../../accounts/auth.js";
import { sendError } from "../../errors.js";
import { chatService } from "../fortnite/chat.js";

export function publicAccountRoutes({ accounts, tokens }) {
  const router = express.Router();

  const find = (id) => accounts.get(id) ?? (id === chatService.id ? chatService : undefined);

  function findAccount(req, res, next) {
    req.account = find(req.params.accountId);
    if (!req.account) {
      return sendError(res, 404, "errors.com.epicgames.account.account_not_found",
        `Sorry, we couldn't find an account for ${req.params.accountId}`);
    }
    next();
  }

  const accountJson = ({ id, displayName, lastLogin }) => ({ id, displayName, lastLogin, headless: false, tfaEnabled: true });

  // QueryUserInfo (sub_37F0AC0): ?accountId=a&accountId=b, an array of accounts; unknown ids are left out.
  router.get("/account/api/public/account", requireAuth(tokens), (req, res) => {
    const ids = [req.query.accountId ?? []].flat().map(String);
    res.json(ids.map(find).filter(Boolean).map((account) => ({ ...accountJson(account), externalAuths: {} })));
  });

  // QueryUserIdFromDisplayName (sub_378C700) reads id: how "add a friend by name" finds the account.
  router.get("/account/api/public/account/displayName/:displayName", requireAuth(tokens), (req, res) => {
    const account = accounts.findByName(req.params.displayName);
    if (!account) {
      return sendError(res, 404, "errors.com.epicgames.account.account_not_found",
        `Sorry, we couldn't find an account for ${req.params.displayName}`);
    }
    res.json(accountJson(account));
  });

  // The persona service's QueryUserIdMapping (OnlinePersonaMcp, sub_3822250 builds /api/public/account/lookup?q=`name, sub_3860640
  // parses the reply): the friends list's "add by name" goes through it.
  router.get("/persona/api/public/account/lookup", requireAuth(tokens), (req, res) => {
    const account = accounts.findByName(String(req.query.q ?? ""));
    if (!account) {
      return sendError(res, 404, "errors.com.epicgames.account.account_not_found",
        `Sorry, we couldn't find an account for ${req.query.q ?? ""}`);
    }
    res.json({ ...accountJson(account), externalAuths: {} });
  });

  // A player's own account info also has its email (#64), as Epic's did; other players' never do.
  router.get("/account/api/public/account/:accountId", requireAuth(tokens), findAccount, (req, res) => {
    const own = req.session.accountId === req.account.id;
    res.json(own ? { ...accountJson(req.account), email: req.account.email, emailVerified: true } : accountJson(req.account));
  });

  router.get("/account/api/public/account/:accountId/externalAuths", requireAuth(tokens), findAccount, (req, res) => {
    res.json([]);
  });

  router.get("/account/api/epicdomains/ssodomains", (req, res) => {
    res.json([]);
  });

  return router;
}
