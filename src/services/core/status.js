import express from "express";
import { isContactEmailLogin } from "../../accounts/email.js";
import { buildVersions } from "../../builds/detect.js";
import { regionGroup } from "../../matchmaking/regions.js";
import { coreCommit, coreVersion } from "../../version.js";
import { createRateLimiter } from "../portal/ratelimit.js";

// Core's: whether this is a Core-Backend, which version and which commit of it, without logging in. The launcher checks a
// friend's backend with it before starting the game ("Join a friend"), and shows both on its Home page (the version from #8,
// the commit so two backends of one version can be told apart: Core-Backend #488's level-0 screenshot came from one that
// was already 28 minutes behind). It is the one /core/api route other machines get (when remote
// access is on): the rest is for the launcher on this PC. It also names the admin panel's Server Regions (#142, nothing
// else of the settings): a launcher hosting servers for this backend, on this PC or a friend's, gives them the first as
// their -McpRegion (Core-Launcher #8). The launcher knows NA, EU, OCE, BR and ASIA and skips any other region, so NA-East
// and NA-West (Core-Backend #123) are named as North America, which takes both: ticked first, the launcher's servers
// are NA's, not the next region's. A build's own -McpRegion=NAE in the launcher makes its servers NA-East's.
// newestBuild is the changelist of the newest build this Core-Backend knows: the launcher tells a player whose build is
// newer that the backend needs an update (it still logs in, as its season's latest build).
const newestBuild = Math.max(...Object.keys(buildVersions).map(Number));
const launcherRegions = (regions) => [...new Set(regions.map((region) => regionGroup(region) ?? region))];
export function coreStatusRoutes(context = {}) {
  const router = express.Router();
  const authRequirementsLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 30,
    message: "Too many authentication queries. Please wait a moment before trying again."
  });

  function getAuthInfo(req) {
    const config = context.settings?.get?.() ?? {};
    const baseRequirePassword = Boolean(config.requirePassword ?? false);
    // An email sign-in (#120) always needs a password. Whether an account has the address isn't said: this answers anyone.
    if (req.query.username && isContactEmailLogin(String(req.query.username))) {
      return { requirePassword: baseRequirePassword, passwordRequired: true };
    }
    const username = req.query.username ? String(req.query.username).split("@")[0].trim() : null;

    if (username && context.accounts) {
      const account = context.accounts.findByName(username);
      const hasPassword = Boolean(account?.password);
      return {
        requirePassword: baseRequirePassword,
        passwordRequired: hasPassword || baseRequirePassword,
        accountExists: Boolean(account),
        hasPassword
      };
    }

    return {
      requirePassword: baseRequirePassword,
      passwordRequired: baseRequirePassword
    };
  }

  router.get("/core/api/status", (req, res, next) => {
    if (req.query.username !== undefined) {
      return authRequirementsLimiter(req, res, next);
    }
    next();
  }, (req, res) => {
    const base = { name: "Core-Backend", version: coreVersion, commit: coreCommit, newestBuild, serverRegions: launcherRegions(context.settings?.get?.().serverRegions ?? []) };
    if (req.query.username !== undefined || req.query.auth !== undefined) {
      return res.json({
        ...base,
        ...getAuthInfo(req)
      });
    }
    res.json(base);
  });

  router.get("/core/api/auth-requirements", authRequirementsLimiter, (req, res) => {
    res.json(getAuthInfo(req));
  });

  return router;
}
