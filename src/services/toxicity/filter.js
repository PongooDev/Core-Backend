import express from "express";
import { requireAuth } from "../../accounts/auth.js";
import { sendError } from "../../errors.js";

// Epic's text filter, 13.40's (CL-14113327) FOnlineToxicityServiceMcp (its DefaultEngine.ini's Domain toxicity-public-service-prod14 and
// BasePath; 13.30's has neither). A text box in Creative sends what a player typed to the game server
// (UFortControllerComponent_ToxicityService::ServerSanitizeString, 0xFFFF80093B329820; UFortRuntimeOptions'
// bEnableCreativeUserTextSanitizationWithToxicityService is on by default), which asks here with {"text": "..."} (0xFFFF800939E56230)
// and reads {"toxic": bool} (0xFFFF800939E364B0): toxic text is replaced by a fixed ten characters, and no answer is a failed check.
// 14.00 (CL-14211474) adds ServerSanitizeStrings, several texts at once: {"texts": ["..."]} to BasePath + "/bulk" (0xDED960), answered by
// {"isToxic": [bool, ...]}, one for each text (0xDCC4D0: another number of answers is a failed check).
// 🟡 Epic's service judged the text; Core has no word list, so nothing is toxic here.
export function toxicityRoutes({ tokens }) {
  const router = express.Router();
  router.post("/toxicity/api/public/v1/filter/text", requireAuth(tokens), (req, res) => {
    if (typeof req.body?.text !== "string") return sendError(res, 400, "errors.com.epicgames.validation.validation_failed", "Validation Failed. Invalid fields were [text]");
    res.json({ toxic: false });
  });
  router.post("/toxicity/api/public/v1/filter/text/bulk", requireAuth(tokens), (req, res) => {
    const texts = req.body?.texts;
    if (!Array.isArray(texts) || texts.some((text) => typeof text !== "string")) return sendError(res, 400, "errors.com.epicgames.validation.validation_failed", "Validation Failed. Invalid fields were [texts]");
    res.json({ isToxic: texts.map(() => false) });
  });
  return router;
}
