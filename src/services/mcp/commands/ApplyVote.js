import { castVote } from "../../../store/communityvotes.js";

// The item shop's Community Choice (UFortMcpProfileAthena::ApplyVote {offerId}): a vote for one of the outfits.
export function applyVote({ req, session, profileId }) {
  if (profileId !== "athena") return;
  castVote(session, String(req.body?.offerId ?? ""));
}
