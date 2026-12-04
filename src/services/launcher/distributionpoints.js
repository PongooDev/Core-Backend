import express from "express";

// The launcher service's distribution points (PongooDev/Core-Backend #486 by Duo-Vox): the hosts a build's chunks are downloaded
// from, which the mobile clients ask for as they start (no PC build has been seen asking). Epic's public answer, the same list for
// everyone, so no token. Core has no chunks to serve: they are Epic's own hosts.
const distributions = [
  "https://epicgames-download1.akamaized.net/",
  "https://download.epicgames.com/",
  "https://download2.epicgames.com/",
  "https://download3.epicgames.com/",
  "https://download4.epicgames.com/",
  "https://fastly-download.epicgames.com/"
];

export function distributionPointRoutes() {
  const router = express.Router();
  router.get("/launcher/api/public/distributionpoints", (_req, res) => res.json({ distributions }));
  return router;
}
