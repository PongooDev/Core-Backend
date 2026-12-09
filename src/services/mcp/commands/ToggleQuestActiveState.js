import { McpError } from "../../../errors.js";
import { toggleQuestActiveState as toggleQuests } from "../../../profiles/challenges.js";

// 12.00's (CL-11556442) UFortMcpProfileAthena::ToggleQuestActiveState {questIds}: Brutus's Final GHOST or SHADOW Mission
// picked on the faction screen (profiles/challenges.js toggleQuestActiveState). 🟡 Core's refusal of an id that names no
// athena quest, item_not_found as SetPartyAssistQuest's.
export function toggleQuestActiveState({ req, session, profileId }) {
  if (profileId !== "athena") return;
  const questIds = Array.isArray(req.body?.questIds) ? req.body.questIds.filter((id) => typeof id === "string") : [];
  const missing = toggleQuests(session, questIds);
  if (missing.length) throw new McpError("errors.com.epicgames.fortnite.item_not_found", `No quest ${missing.join(", ")}`, missing);
}
