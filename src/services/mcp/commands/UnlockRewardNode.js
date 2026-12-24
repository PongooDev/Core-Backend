import { seasonRewardFunctions } from "../../../profiles/athena.js";
import { unlockRewardNode as openNode } from "../../../profiles/rewardgraphs.js";
import { giveSeasonReward } from "../../../profiles/seasons.js";

// 11.30's (CL-10708866) UFortMcpProfileAthena::UnlockRewardNode {nodeId, rewardGraphId}: 11.31's Winterfest Lodge opens a
// present (profiles/rewardgraphs.js). 12.00 (CL-11556442) adds rewardCfg (a colour picker's hex: the
// Build-A-Brella's colours) and opens Maya's options with it.
export function unlockRewardNode({ req, session, profileId }) {
  if (profileId !== "athena") return;
  const functions = seasonRewardFunctions();
  openNode(session, String(req.body?.rewardGraphId ?? ""), String(req.body?.nodeId ?? ""),
    (rewardSession, reward) => giveSeasonReward(rewardSession, reward, functions), String(req.body?.rewardCfg ?? ""));
}
