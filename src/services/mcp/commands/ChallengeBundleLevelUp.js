import { McpError } from "../../../errors.js";
import { seasonRewardFunctions } from "../../../profiles/athena.js";
import { levelUpChallengeBundle } from "../../../profiles/challenges.js";

// 10.00's (CL-7704164) UFortMcpProfileAthena::ChallengeBundleLevelUp {bundleIdToLevel}, a Mission's prestige: the bundle
// item (bundleIdToLevel, its item id) levels up and gives its prestige quests (profiles/challenges.js
// levelUpChallengeBundle).
export function challengeBundleLevelUp({ req, session }) {
  const bundleItemId = String(req.body?.bundleIdToLevel ?? "");
  const result = levelUpChallengeBundle(session, bundleItemId, seasonRewardFunctions());
  if (result.error) throw new McpError(`errors.com.epicgames.fortnite.${result.error}`, `Challenge bundle ${bundleItemId} can't level up`);
}
