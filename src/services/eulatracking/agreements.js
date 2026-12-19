import express from "express";
import { requireAuth } from "../../accounts/auth.js";
import { getBuild } from "../../builds/detect.js";
import { agreement } from "./eula.js";

// 12.00, the builds the legal screen's failure was reported on (12.41).
const chapter2Season2Build = 11556442;

export function eulaRoutes({ tokens, dataDir }) {
  const router = express.Router();

  // The host's agreement (eula.js), for the legal screen; whether an account has one to accept is the account route below:
  // never. The shared route is also a login check, which earlier builds are left answering as before (204).
  const send = (req, res) => {
    const found = agreement(req.params.key, req.query.locale, dataDir);
    if (!found) return res.status(204).end();
    res.json(found);
  };
  router.get("/eulatracking/api/public/agreements/:key", requireAuth(tokens), send);
  router.get("/eulatracking/api/shared/agreements/:key", requireAuth(tokens), (req, res) => {
    if (Number(getBuild(req)) >= chapter2Season2Build) return send(req, res);
    res.status(204).end();
  });

  router.get("/eulatracking/api/public/agreements/:key/account/:accountId", requireAuth(tokens), (req, res) => {
    res.status(204).end();
  });

  return router;
}
