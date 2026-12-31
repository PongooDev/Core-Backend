import express from "express";
import { requireAuth } from "../../accounts/auth.js";
import { currentBuild } from "../../builds/context.js";
import { sendError } from "../../errors.js";
import { requestCountry } from "../../store/regionprices.js";
import { chatService } from "../fortnite/chat.js";

// How long QueryUserInfo waits for a gameserver to report an id it doesn't know (accounts/bots.js).
const botReportWaitMs = 1000;

export function publicAccountRoutes({ accounts, tokens, botAccounts }) {
  const router = express.Router();

  const find = (id) => accounts.get(id) ?? (id === chatService.id ? chatService : botAccounts.get(id));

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
  // A client asks for each squadmate's, a bot's too.
  router.get("/account/api/public/account", requireAuth(tokens), async (req, res) => {
    const ids = [req.query.accountId ?? []].flat().map(String);
    await botAccounts.waitFor(ids.filter((id) => !find(id)), botReportWaitMs);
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

  // The country of the player's account. 15.00's catalog service takes it from this answer (0x13FDC20; every field but
  // id, lastLogin and headless becomes an attribute of the user, 0x13C1300) and drops every real-money offer without
  // one: an offer counts when the country isn't in its countriesBlacklist (0x131D000, called by the bulk answer's handler
  // 0x132B6A0), and an empty country never does. No offer left, no price is asked for and the shop has no packs
  // (CoreV2 #1245). 14.60 has no such check (0xEA8D20), so older builds' answer stays as it was.
  const countryBuild = 14835335;
  const country = (req) => (Number(currentBuild()) >= countryBuild ? { country: requestCountry(req) } : {});

  // A player's own account info also has its email (#64), as Epic's did; other players' never do.
  router.get("/account/api/public/account/:accountId", requireAuth(tokens), findAccount, (req, res) => {
    const own = req.session.accountId === req.account.id;
    res.json(own ? { ...accountJson(req.account), email: req.account.email, emailVerified: true, ...country(req) } : accountJson(req.account));
  });

  router.get("/account/api/public/account/:accountId/externalAuths", requireAuth(tokens), findAccount, (req, res) => {
    res.json([]);
  });

  router.get("/account/api/epicdomains/ssodomains", (req, res) => {
    res.json([]);
  });

  return router;
}
