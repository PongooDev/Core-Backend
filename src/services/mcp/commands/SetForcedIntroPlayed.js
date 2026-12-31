import { McpError } from "../../../errors.js";
import { forcedIntroPlayedStat, keepsForcedIntroPlayed, zeroCrisisIntroName } from "../../../events/zerocrisis.js";

// SetForcedIntroPlayed {forcedIntroName} (UFortMcpProfileCommonCore's, 16.00 CL-15685441 0x4DC2D88): the account has seen the season's opening
// (events/zerocrisis.js), so its next launch goes to the lobby. Not kept while the admin panel has it play on every launch. 🟡 An intro no build
// has is refused with Core's own error.
export function setForcedIntroPlayed({ req, session }) {
  const name = String(req.body?.forcedIntroName ?? "");
  if (name.toLowerCase() !== zeroCrisisIntroName.toLowerCase()) throw new McpError("errors.com.epicgames.fortnite.invalid_parameter", "forcedIntroName is no intro this server knows");
  if (!keepsForcedIntroPlayed()) return;
  const tracker = session.profile("profile0");
  if (tracker.profile.stats.attributes[forcedIntroPlayedStat] !== zeroCrisisIntroName) tracker.setStat(forcedIntroPlayedStat, zeroCrisisIntroName);
}
