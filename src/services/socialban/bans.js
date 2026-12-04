import express from "express";
import { requireAuth } from "../../accounts/auth.js";

// Epic's social ban service (social-ban-public-service-live.ol.epicgames.com), new in 10.30 (CL-8569414):
// FOnlineSocialBanServiceMcp's DefaultEngine.ini section is BasePath "/socialban/api/public/v1" with GetSocialBanUrl
// "/`AccountId/ban". GetSocialBan (10.30 RVA 0x5430D0) asks it for the local account once its cache (300 s) has no record,
// and its completion (0x543E80) takes either a JSON ban record (its serializer, 0x588050, reads "starts_at" and
// "ends_at") or HTTP 204 as a successful answer, and caches the result; the social panel's RichText_SocialBan text
// (UFortSocialToolkit::HandleSocialBanStatusChanged) shows only for a banned player. Core has no social bans, so every
// account is answered 204, no ban. 10.40 (CL-9380822) keeps the section's BasePath and GetSocialBanUrl (only its
// "Fortnite" environment's Domain row is gone; the Prod one stays) and adds FortSocialBanModal, so it is answered the same.
export function socialBanRoutes({ tokens }) {
  const router = express.Router();
  router.get("/socialban/api/public/v1/:accountId/ban", requireAuth(tokens), (req, res) => res.status(204).end());
  // 11.20 (CL-10297577) adds GetUserSummaryUrl "/`AccountId", AckBanUrl "/`AccountId/ban/ack" and AckWarningUrl "/`AccountId/warning/ack" to
  // the section: an account without a ban or a warning has nothing to tell or to acknowledge. 🟡 204 as for the ban; the requests'
  // methods aren't read from the client.
  router.get("/socialban/api/public/v1/:accountId", requireAuth(tokens), (req, res) => res.status(204).end());
  router.all(["/socialban/api/public/v1/:accountId/ban/ack", "/socialban/api/public/v1/:accountId/warning/ack"], requireAuth(tokens), (req, res) => res.status(204).end());
  return router;
}
