import express from "express";
import { requireAuth, requireDedicatedServer } from "../../accounts/auth.js";
import { sendError } from "../../errors.js";

const maxPerReport = 200;
const isText = (value, max) => typeof value === "string" && value.trim() !== "" && value.length <= max;

// Core's: POST /core/api/bots/accounts {bots: [{id, displayName}]}, a gameserver's bots as it names them, for the account
// service (accounts/bots.js). Without an answer for a bot's id the client never finishes its social user, and the squad
// bar shows no portrait for it (PongooDev/CoreV2#1278).
export function coreBotRoutes({ tokens, botAccounts }) {
  const router = express.Router();

  router.post("/core/api/bots/accounts", requireAuth(tokens), requireDedicatedServer, (req, res) => {
    const bots = req.body?.bots;
    if (!Array.isArray(bots) || bots.length > maxPerReport || !bots.every((bot) => isText(bot?.id, 128) && isText(bot?.displayName, 64))) {
      return sendError(res, 400, "errors.com.epicgames.common.json_mapping_error", `bots must be a list of at most ${maxPerReport} {id, displayName}`);
    }
    botAccounts.report(bots);
    res.status(204).end();
  });

  return router;
}
