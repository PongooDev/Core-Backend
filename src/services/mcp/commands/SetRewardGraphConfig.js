import { setRewardGraphConfig as savePicks } from "../../../profiles/rewardgraphs.js";

// 12.00's (CL-11556442) UFortMcpProfileAthena::SetRewardGraphConfig {state, rewardGraphId}: Maya's screen saves the player's
// picks (profiles/rewardgraphs.js).
export function setRewardGraphConfig({ req, session, profileId }) {
  if (profileId !== "athena") return;
  savePicks(session, String(req.body?.rewardGraphId ?? ""), req.body?.state ?? []);
}
