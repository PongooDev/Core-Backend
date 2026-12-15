import express from "express";
import { sendError } from "../../errors.js";

// Epic's IP data service (ip-data-service-prod.ak.epicgames.com, [OnlineSubsystemMcp.OnlineIPDataMcp] with an empty
// BasePath), CoreV2 #1154. A video whose master.blurl carries "regionlockdata" ({allow_on_error, type: "continent",
// limits: {EU: "Res=656"}, content_id}; the Creative TV device's stock streams, EDYpcqIZVYWRrzDf among them) only plays
// once this service clears it: the streamed media source (12.41 0x7FF7BF457B30) POSTs that object as is to
// "/region/check" (FOnlineIPDataMcp, ctor 0x7FF7BDFBDD80, request 0x7FF7BDFD5840), and the answer's handler
// (0x7FF7BDFD5E40) reads "resolved" and "allowed": the video plays only when both are true (0x7FF7BF443070), any other
// answer fails it ("MCP: Content Region Check request failed with error code 404", then "Video stream request failed").
// The limits themselves (a resolution cap per continent) the client applies from the blurl (0x7FF7BF454A00), not from
// this answer. Epic resolved the caller's IP to a continent; Core has no IP geolocation, so every player is answered as
// Epic answered one whose continent the content doesn't block: resolved, and allowed.
export function ipDataRoutes() {
  const router = express.Router();

  router.post("/region/check", (req, res) => {
    const lock = req.body;
    if (!lock || typeof lock !== "object" || Array.isArray(lock) || typeof lock.content_id !== "string" || !lock.content_id) {
      return sendError(res, 400, "errors.com.epicgames.validation.validation_failed", "Validation Failed. 'content_id' is required.");
    }
    res.json({ resolved: true, allowed: true });
  });

  return router;
}
