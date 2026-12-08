import { advanceAthenaClientObjectives } from "../../../profiles/athena.js";
import { advanceObjective } from "../../../profiles/progress.js";

// Save the World's tracker (profile0) and, from the lobby's client stat events, Battle Royale's (athena).
export function updateQuestClientObjectives({ req, session, profileId }) {
  if (profileId === "athena") return advanceAthenaClientObjectives(session, req.body?.advance);
  for (const { statName, count } of req.body?.advance ?? []) {
    if (typeof statName === "string" && Number.isInteger(count) && count > 0) advanceObjective(session, statName, count);
  }
}
