import express from "express";
import { requireAuth } from "../../accounts/auth.js";

export function lightswitchRoutes({ tokens, maintenance }) {
  const router = express.Router();

  router.get("/lightswitch/api/service/bulk/status", requireAuth(tokens), (req, res) => {
    const ids = [req.query.serviceId ?? []].flat().map(String);
    // maintenance.js. A game that names no service is told of its own, as Epic's answered with every service there is.
    if (maintenance?.downFor(req)) {
      const message = maintenance.message() || "Fortnite is undergoing maintenance.";
      return res.json((ids.length ? ids : ["Fortnite"]).map((serviceInstanceId) => ({ serviceInstanceId, status: "DOWN", message })));
    }
    res.json(ids.map((serviceInstanceId) => ({ serviceInstanceId, status: "UP" })));
  });

  return router;
}
