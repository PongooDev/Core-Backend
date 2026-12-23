import fs from "node:fs";
import path from "node:path";
import { DamagedJsonError, readJson, writeJson } from "../json-file.js";

// Friends, block lists and the account's friend settings, one file per account (accounts/<id>/friends.json):
//   {friends: {<accountId>: {status: "ACCEPTED" | "PENDING", direction: "INBOUND" | "OUTBOUND", created, alias?}}, blocked: [ids],
//    settings: {acceptInvites}, recent: {<accountId>: lastPlayed}}
// alias is the nickname the owner gave a friend (11.10), the owner's alone: the friend's own file has none of it.
// A file written before the settings existed reads as Epic's default, acceptInvites "public".
// A friendship is always written to both accounts, each from its own side.
// recent is the account's recent players, the accounts it played a match with and when (recordRecentPlayers).
// subscriptions are the accounts whose coming online the owner asked to hear of (the presence service's subscriptions,
// 12.x), nudged the accounts the owner nudged to subscribe to it, with when; subscriptionSettings whether the owner broadcasts
// its coming online to its subscribers ({broadcast: {enabled}}, 12.30's FFriendSubscriptionSettings).
const maxRecentPlayers = 50;

export function createFriendStore(dataDir) {
  const cache = new Map();
  const file = (id) => path.join(dataDir, "accounts", id, "friends.json");

  // A file that can't be read (json-file.js) counts as empty: other players' lists, searches and match reports read it too. It is
  // kept beside the new one, for the host to repair.
  function readSaved(id) {
    try {
      return fs.existsSync(file(id)) ? readJson(file(id)) : {};
    } catch (error) {
      if (!(error instanceof DamagedJsonError)) throw error;
      const kept = `${file(id)}.damaged-${Date.now()}`;
      fs.renameSync(file(id), kept);
      console.error(`${file(id)} is damaged (${error.reason}): the account starts with no friends, the damaged file is kept as ${path.basename(kept)}`);
      return {};
    }
  }

  function load(id) {
    if (!cache.has(id)) {
      const saved = readSaved(id);
      cache.set(id, { friends: saved.friends ?? {}, blocked: saved.blocked ?? [], settings: { acceptInvites: saved.settings?.acceptInvites ?? "public" },
        recent: saved.recent ?? {}, subscriptions: saved.subscriptions ?? [], nudged: saved.nudged ?? {},
        subscriptionSettings: { broadcast: { enabled: saved.subscriptionSettings?.broadcast?.enabled ?? true } } });
    }
    return cache.get(id);
  }

  const save = (...ids) => ids.forEach((id) => writeJson(file(id), load(id)));

  function link(a, b, status, created = new Date().toISOString()) {
    load(a).friends[b] = { status, direction: "OUTBOUND", created };
    load(b).friends[a] = { status, direction: "INBOUND", created };
  }

  function unlink(a, b) {
    const had = Boolean(load(a).friends[b] || load(b).friends[a]);
    delete load(a).friends[b];
    delete load(b).friends[a];
    return had;
  }

  return {
    // Copies, so a caller's "before" survives the change it is about to make.
    get(owner, other) {
      const entry = load(owner).friends[other];
      return entry && { ...entry };
    },

    list: (owner) => Object.entries(load(owner).friends).map(([accountId, entry]) => ({ accountId, ...entry })),

    // Accounts that see each other's presence.
    accepted: (owner) => Object.entries(load(owner).friends).filter(([, entry]) => entry.status === "ACCEPTED").map(([id]) => id),

    // The nickname the owner gives a friend (11.10's Add Nickname), null to take it off. False without that friend.
    setAlias(owner, other, alias) {
      const entry = load(owner).friends[other];
      if (entry?.status !== "ACCEPTED") return false;
      if (alias === null) delete entry.alias;
      else entry.alias = alias;
      save(owner);
      return true;
    },

    isBlocked: (owner, other) => load(owner).blocked.includes(other),

    blocked: (owner) => [...load(owner).blocked],

    // A request, or the answer to one: sending a request to someone who already asked you accepts theirs.
    // Returns "requested", "accepted" or null when nothing changed.
    request(from, to) {
      const existing = load(from).friends[to];
      if (existing?.status === "ACCEPTED" || existing?.direction === "OUTBOUND") return null;
      if (existing?.direction === "INBOUND") {
        load(from).friends[to].status = "ACCEPTED";
        load(to).friends[from].status = "ACCEPTED";
        save(from, to);
        return "accepted";
      }
      link(from, to, "PENDING");
      save(from, to);
      return "requested";
    },

    // Removing a friend, or rejecting or cancelling a request. Returns the entry as it was, or null.
    remove(owner, other) {
      const entry = load(owner).friends[other];
      if (!unlink(owner, other)) return null;
      save(owner, other);
      return entry ?? null;
    },

    // A deleted account leaves the lists of its friends (and of those with a request between them), whose ids are returned.
    // Its own file goes with the account.
    forget(id) {
      const others = Object.keys(load(id).friends).filter((other) => load(other).friends[id]);
      for (const other of others) {
        delete load(other).friends[id];
        save(other);
      }
      cache.delete(id);
      return others;
    },

    // Blocking also ends any friendship or request between the two.
    block(owner, other) {
      const entry = load(owner).friends[other] ?? null;
      unlink(owner, other);
      if (!load(owner).blocked.includes(other)) load(owner).blocked.push(other);
      save(owner, other);
      return entry;
    },

    // The account's friend settings (Epic's FriendsSettings): the one field the client deserializes is acceptInvites
    // (FriendSettingsMcp, 6.22 0x4F82B0). An account that never set it accepts invites from anyone, Epic's default.
    settings(owner) {
      return { acceptInvites: load(owner).settings.acceptInvites };
    },

    setSettings(owner, acceptInvites) {
      load(owner).settings.acceptInvites = acceptInvites;
      save(owner);
      return { acceptInvites };
    },

    // The Recent Players list (FOnlineRecentPlayerMcp {accountId, lastPlayed}, 12.00 0x...8F4A1580), newest first. The
    // clients only read it (the owner's logs show GETs of /api/v1/<id>/recent/fortnite and no AddRecentPlayers POST), so
    // Epic's service filled it from the matches it heard of; here, from the matches recorded (services/fortnite/
    // battleroyale.js). 🟡 How many Epic's kept isn't in the client: the most recent maxRecentPlayers.
    recentPlayers(owner) {
      return Object.entries(load(owner).recent).map(([accountId, lastPlayed]) => ({ accountId, lastPlayed }))
        .sort((a, b) => Date.parse(b.lastPlayed) - Date.parse(a.lastPlayed));
    },

    recordRecentPlayers(owner, others, at = new Date()) {
      const recent = load(owner).recent;
      const lastPlayed = at.toISOString();
      for (const other of others) if (other !== owner) recent[other] = lastPlayed;
      const kept = Object.entries(recent).sort(([, a], [, b]) => Date.parse(b) - Date.parse(a)).slice(0, maxRecentPlayers);
      load(owner).recent = Object.fromEntries(kept);
      save(owner);
    },

    // Presence subscriptions (FOnlinePresenceMcp Subscribe/Unsubscribe/QuerySubscriptions, 12.21). False when nothing changed.
    subscriptions: (owner) => [...load(owner).subscriptions],

    subscribe(owner, other) {
      const list = load(owner).subscriptions;
      if (list.includes(other)) return false;
      list.push(other);
      save(owner);
      return true;
    },

    unsubscribe(owner, other) {
      const list = load(owner).subscriptions;
      if (!list.includes(other)) return false;
      list.splice(list.indexOf(other), 1);
      save(owner);
      return true;
    },

    // The presence subscription settings (FOnlinePresenceMcp QuerySubscriptionSettings / UpdateSubscriptionSettings, 12.30).
    // 🟡 Epic's default isn't in the client: broadcasting on, so subscribing to a friend works until the friend turns it off.
    subscriptionSettings: (owner) => ({ broadcast: { ...load(owner).subscriptionSettings.broadcast } }),

    setSubscriptionSettings(owner, enabled) {
      load(owner).subscriptionSettings = { broadcast: { enabled } };
      save(owner);
      return { broadcast: { enabled } };
    },

    // The accounts the owner nudged (SendSubscriptionNudge), oldest first.
    nudged: (owner) => Object.entries(load(owner).nudged).sort(([, a], [, b]) => Date.parse(a) - Date.parse(b)).map(([id]) => id),

    nudge(owner, other, at = new Date()) {
      load(owner).nudged[other] = at.toISOString();
      save(owner);
    },

    unblock(owner, other) {
      const blocked = load(owner).blocked;
      if (!blocked.includes(other)) return false;
      blocked.splice(blocked.indexOf(other), 1);
      save(owner);
      return true;
    }
  };
}
