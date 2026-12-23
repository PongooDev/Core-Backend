import express from "express";
import { requireAuth } from "../../accounts/auth.js";
import { inSlices } from "../../slices.js";

// The user search service (OnlineSubsystemMcp's FOnlineUserSearchMcp, new in 11.40, CL-11039906: DefaultEngine.ini's
// [OnlineSubsystemMcp.OnlineUserSearchMcp <env>] Domain, user-search-*). QueryUsers asks GET <domain>/api/v1/search with prefix
// and platform (epic, XBL, PSN, SWT or nsw: the exe's strings beside the URL) and wraps the reply as {"results": <body>}, so the
// body is an array; each entry's accountId, matches [{value, platform}], matchType, epicMutuals and sortPosition are read. Later
// builds put the asking account in the path (/api/v1/search/{accountId}), which is answered the same. Core's accounts have only
// their Epic display name, so another platform matches none. The matches are the accounts whose display name starts with the
// prefix (case-insensitive), the exact name first, then by name, each with the friends it shares with the asker as Epic's
// epicMutuals. 🟡 How many Epic's service returned isn't recorded: at most maxResults here.
export const maxResults = 100;

export function userSearchRoutes({ accounts, tokens, friends }) {
  const router = express.Router();

  const mutualFriends = (a, b) => {
    const own = new Set(friends.accepted(a));
    return friends.accepted(b).filter((id) => own.has(id)).length;
  };

  router.get(["/api/v1/search", "/api/v1/search/:accountId"], requireAuth(tokens), async (req, res) => {
    const prefix = String(req.query.prefix ?? "").trim().toLowerCase();
    const platform = String(req.query.platform ?? "epic").toLowerCase();
    if (!prefix || platform !== "epic") return res.json([]);
    const asker = req.session.accountId;
    // Each one's block list is a file of its own.
    const found = (await inSlices(accounts.list(), (account) => (account.id !== asker && account.displayName?.toLowerCase().startsWith(prefix)
      && !friends.blocked(account.id).includes(asker) ? account : null))).filter(Boolean)
      .sort((a, b) => Number(b.displayName.toLowerCase() === prefix) - Number(a.displayName.toLowerCase() === prefix)
        || a.displayName.localeCompare(b.displayName))
      .slice(0, maxResults);
    res.json(found.map(({ id, displayName }, sortPosition) => ({ accountId: id, matches: [{ value: displayName, platform: "epic" }],
      matchType: displayName.toLowerCase() === prefix ? "exact" : "prefix", epicMutuals: mutualFriends(asker, id), sortPosition })));
  });

  return router;
}
