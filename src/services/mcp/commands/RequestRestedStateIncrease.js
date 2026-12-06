import { requestRestedStateIncrease as increaseRestedXp } from "../../../profiles/athena.js";

// 11.30's (CL-10708866) UFortMcpProfileAthena::RequestRestedStateIncrease {timeToCompensateFor, restedXpGenAccumulated}: 11.31's
// Winterfest Lodge fireplace adds Supercharged XP (profiles/athena.js).
export function requestRestedStateIncrease({ req, session, profileId }) {
  if (profileId !== "athena") return;
  increaseRestedXp(session, req.body?.timeToCompensateFor, req.body?.restedXpGenAccumulated);
}
