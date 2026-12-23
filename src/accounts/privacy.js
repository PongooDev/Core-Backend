import path from "node:path";
import { readJson, writeJson } from "../json-file.js";

// Each account's privacy settings, <dataDir>/accounts/<accountId>/privacy.json (services/fortnite/privacy.js), kept in
// memory once read: a global leaderboard asks for every account it ranks.
export function createPrivacyStore(dataDir) {
  const cache = new Map();
  const file = (accountId) => path.join(dataDir, "accounts", accountId, "privacy.json");
  const load = (accountId) => {
    if (!cache.has(accountId)) {
      let saved = {};
      try { saved = readJson(file(accountId)) ?? {}; } catch { /* never set */ }
      cache.set(accountId, saved);
    }
    return cache.get(accountId);
  };
  return {
    // An account that never set it has opted in.
    optedOutOfLeaderboards: (accountId) => load(accountId).optOutOfPublicLeaderboards === true,
    setOptOutOfLeaderboards(accountId, optOutOfPublicLeaderboards) {
      const next = { ...load(accountId), optOutOfPublicLeaderboards };
      writeJson(file(accountId), next);
      cache.set(accountId, next);
    }
  };
}
