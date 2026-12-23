// The gameserver's write locks on a player's world profiles (theater0, outpost0). The game keeps a profile
// write-locked only while every response for it carries `lockExpiration` (FProfileUpdate.LockExpiration, FDateTime):
// UMcpProfile's response handler (sub_390AA80) releases the lock ("Write Lock released for *%s as part of response")
// when a locked profile's response has none, and the server only saves (IsSafeToSave) while locked. The lock is taken
// by LockProfiles ("Write Lock acquired for *%s", sub_390C470) and given back by UnlockProfiles /
// UnlockProfileForWrite. Each server command renews it; the timeout comes from the request's
// X-EpicGames-ProfileWriteLock header (`key=%s; timeout=%d; profileIds=%s`) when it has one.
//
// Core's own choice (🟡, Epic's answer isn't known): a lock that ran out comes back with the next command of the server that
// took it, told by its access token, if no other server has locked the profiles since. The server saves every 90 s
// (FortWorldManager's SaveFrequency_Seconds), so only a stall of the host's PC gets past the timeout, and the game would then save
// no more of that player's backpack. Once another server has taken a lock that ran out, the first one's commands get no lock.
const defaultTimeoutSeconds = 300;
const isWorldProfile = (profileId) => /^(theater|outpost)\d+$/.test(profileId);

export function createProfileLocks() {
  const locks = new Map();

  return {
    lock(accountId, server, timeoutSeconds = defaultTimeoutSeconds) {
      const held = locks.get(accountId);
      const lost = new Set(held?.lost);
      if (held && held.server !== server && held.expires < Date.now()) lost.add(held.server);
      lost.delete(server);
      locks.set(accountId, { server, lost, timeoutSeconds, expires: Date.now() + timeoutSeconds * 1000 });
    },

    unlock(accountId) {
      locks.delete(accountId);
    },

    renew(accountId, server) {
      const held = locks.get(accountId);
      if (!held || held.lost.has(server)) return;
      if (held.expires >= Date.now() || held.server === server) held.expires = Date.now() + held.timeoutSeconds * 1000;
    },

    // Whether a gameserver holds the account's world profiles now.
    isHeld(accountId) {
      return (locks.get(accountId)?.expires ?? 0) >= Date.now();
    },

    // The lockExpiration a response to this server for this profile carries, or undefined when it doesn't hold the lock.
    expiration(accountId, profileId, server) {
      const held = locks.get(accountId);
      return held && isWorldProfile(profileId) && !held.lost.has(server) && held.expires >= Date.now() ? new Date(held.expires).toISOString() : undefined;
    }
  };
}

// X-EpicGames-ProfileWriteLock: key=...; timeout=60; profileIds=theater0,outpost0
export function lockTimeout(header) {
  const match = /(?:^|;)\s*timeout=(\d+)/.exec(header ?? "");
  return match ? Number(match[1]) : undefined;
}
