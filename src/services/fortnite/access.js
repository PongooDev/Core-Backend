import express from "express";
import { requireAuth, requireOwnAccount } from "../../accounts/auth.js";

export function accessRoutes({ tokens }) {
  const router = express.Router();

  router.post("/fortnite/api/game/v2/tryPlayOnPlatform/account/:accountId", requireAuth(tokens), requireOwnAccount, (req, res) => {
    res.type("text/plain").send("true");
  });

  router.get("/fortnite/api/game/v2/enabled_features", requireAuth(tokens), (req, res) => {
    res.json([]);
  });

  return router;
}

import express from "express";
import { requireAuth, requireOwnAccount } from "../../accounts/auth.js";

export function accessRoutes({ tokens }) {
  const router = express.Router();

  // Epic Launcher distribution points
  router.get("/launcher/api/public/distributionpoints", (_req, res) => {
    res.json({
      distributions: [
        "https://epicgames-download1.akamaized.net/",
        "https://download.epicgames.com/",
        "https://download2.epicgames.com/",
        "https://download3.epicgames.com/",
        "https://download4.epicgames.com/",
        "https://fastly-download.epicgames.com/"
      ]
    });
  });

  router.post("/fortnite/api/game/v2/tryPlayOnPlatform/account/:accountId", requireAuth(tokens), requireOwnAccount, (req, res) => {
    res.type("text/plain").send("true");
  });

  router.get("/fortnite/api/game/v2/enabled_features", requireAuth(tokens), (req, res) => {
    res.json([]);
  });

  return router;
}
