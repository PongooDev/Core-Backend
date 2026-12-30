import express from "express";
import { requireAuth } from "../../accounts/auth.js";
import { sendError } from "../../errors.js";

// Epic's data asset directory: new versions of single data assets, laid over the paks' own while the game runs. 15.10 (CL-15014719) sends
//   POST /api/v1/assets/{app}/{branch}/{changelist}?appId=Fortnite   {"FortPlaylistAthena": 0}
// the asset types it watches, each with the promotion it has already (0: none). The answer has each type's
//   {meta: {revision, headRevision, revisedAt, promotion, promotedAt}, assets: {name: {meta, assetData, ...}}}
// (15.20 CL-15070882's parsers: a type 0xFFFF8008FE67F960, its meta 0xFFFF8008FE67F900, an asset 0xFFFF8008FE503D90), and
// UDataAssetDirectoryManager's OnUpdateCheckComplete (0xFFFF8008FE5017F0) patches the assets listed. A type without assets is "nothing new";
// an error leaves the check failed. Core changes playlists by the hotfix (services/fortnite/cloudstorage.js), never here, so no type has
// ever had a promotion and every asset is the build's own.
const typeName = /^[A-Za-z][A-Za-z0-9_]{0,127}$/;
const maxTypes = 64;

export function assetDirectoryRoutes({ tokens }) {
  const router = express.Router();
  router.post("/api/v1/assets/:app/:branch/:changelist", requireAuth(tokens), (req, res) => {
    const asked = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? Object.keys(req.body) : [];
    if (asked.length > maxTypes || !asked.every((name) => typeName.test(name))) {
      return sendError(res, 400, "errors.com.epicgames.validation.validation_failed", "The body names each asset type and its promotion");
    }
    res.json(Object.fromEntries(asked.map((name) => [name, { meta: { promotion: 0 }, assets: {} }])));
  });
  return router;
}
