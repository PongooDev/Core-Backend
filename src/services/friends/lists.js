import express from "express";
import { requireAuth, requireOwnAccount } from "../../accounts/auth.js";
import { sendError } from "../../errors.js";

const apiObjects = "com.epicgames.friends.core.apiobjects";

// The friends service (OnlineSubsystemMcp's FOnlineFriendsMcp). The client reads accountId, status, direction and
// created from each friend (ReadFriendsList, sub_378D970; 5.41 0x4C75B0); requests and answers are both POST
// .../friends/{id}/{friend} (SendInvite, AcceptInvite), removals and rejections DELETE it. Each change is also pushed to
// both accounts over XMPP as Friend {accountId, status, direction, created, favorite} or FriendRemoval {accountId,
// reason} (sub_37665A0; 5.41 reads the Friend's created too, 0x4DB660), so the other player's game updates without
// asking, and the two start or stop seeing each other's presence.
export function friendsRoutes({ accounts, tokens, friends, xmpp }) {
  const router = express.Router();
  const base = "/friends/api/public";
  const v1 = "/friends/api/v1";

  function findOther(param) {
    return (req, res, next) => {
      req.other = accounts.get(req.params[param]);
      if (!req.other) {
        return sendError(res, 404, "errors.com.epicgames.account.account_not_found",
          `Sorry, we couldn't find an account for ${req.params[param]}`);
      }
      if (req.other.id === req.params.accountId) {
        return sendError(res, 400, "errors.com.epicgames.friends.self_friendship", "You can't do that with yourself");
      }
      next();
    };
  }

  // A friend as Epic's friends service had it: when the friendship (or the request) was made, ISO 8601, and whether
  // it is a favorite, which nothing sets. Without created the client logged "Field created was not found" and "Json
  // Value of type 'Null' used as a 'String'" once for each friend as the list came in (#398, #403).
  const friendJson = ({ accountId, status, direction, created }) => ({ accountId, status, direction, created, favorite: false });

  // The friends, requests and blocks of accounts that still exist. Before an account's deletion took it off its friends' lists
  // (friends/store.js forget) it stayed there, and no request about it could take it off (findOther).
  const listed = (owner) => friends.list(owner).filter(({ accountId }) => accounts.get(accountId));
  const listedBlocks = (owner) => friends.blocked(owner).filter((id) => accounts.get(id));

  // Tells both accounts how things stand between them now. `before` is a's entry for b before the change.
  function announce(a, b, before) {
    const reason = before?.status === "PENDING" ? "REJECTED" : "DELETED";
    for (const [owner, other] of [[a, b], [b, a]]) {
      const entry = friends.get(owner, other);
      if (entry) xmpp.notify(owner, `${apiObjects}.Friend`, friendJson({ accountId: other, ...entry }));
      else xmpp.notify(owner, `${apiObjects}.FriendRemoval`, { accountId: other, reason });
    }
    const wasFriend = before?.status === "ACCEPTED";
    const isFriend = friends.get(a, b)?.status === "ACCEPTED";
    if (wasFriend !== isFriend) xmpp.contactsChanged(a, b, isFriend);
  }

  router.get(`${base}/friends/:accountId`, requireAuth(tokens), requireOwnAccount, (req, res) => {
    const all = listed(req.params.accountId);
    const shown = req.query.includePending === "true" ? all : all.filter((entry) => entry.status === "ACCEPTED");
    res.json(shown.map(friendJson));
  });

  router.delete([`${base}/friends/:accountId`, `${v1}/:accountId/friends`], requireAuth(tokens), requireOwnAccount, (req, res) => {
    for (const { accountId } of friends.list(req.params.accountId)) {
      announce(req.params.accountId, accountId, friends.remove(req.params.accountId, accountId));
    }
    res.status(204).end();
  });

  // A request or the answer to one. Epic's refusals, as 12.00's UFortSocialToolkit::OnFriendInviteComplete (CL-11556442
  // 0xFFFF800890BD5B40) sorts them into ESendFriendInviteFailureReason (0xFFFF800890BC4440): cannot_friend_blocked_account
  // (BlockedByTarget), cannot_friend_due_to_target_settings (AutoDeclined: the other declines requests, below); the friends
  // service's friend_request_already_sent and duplicate_friendship (OnlineSubsystemMcp's error table, 0xFFFF80088F25A670) for a
  // request already sent and a friend already made. 🟡 Their HTTP statuses are Core's (403 and 409); the client reads the code.
  router.post([`${base}/friends/:accountId/:friendId`, `${v1}/:accountId/friends/:friendId`], requireAuth(tokens), requireOwnAccount, findOther("friendId"), (req, res) => {
    const me = req.params.accountId;
    const other = req.other.id;
    if (friends.isBlocked(me, other) || friends.isBlocked(other, me)) {
      return sendError(res, 403, "errors.com.epicgames.friends.cannot_friend_blocked_account",
        `Cannot send a friend request to ${other}: one of you has blocked the other`, [other]);
    }
    const before = friends.get(me, other);
    if (before?.status === "ACCEPTED") {
      return sendError(res, 409, "errors.com.epicgames.friends.duplicate_friendship", `Friendship between ${me} and ${other} already exists.`, [me, other]);
    }
    if (before?.direction === "OUTBOUND") {
      return sendError(res, 409, "errors.com.epicgames.friends.friend_request_already_sent", `Friendship request has already been sent to ${other}`, [other]);
    }
    // The other's friend settings (12.00's social settings toggle, 0xFFFF800890BDE1A0, sends acceptInvites "PRIVATE" to
    // decline friend requests and "PUBLIC" to take them): a new request to an account that declines them is refused. An
    // answer to the other's own request still makes the friendship.
    if (before?.direction !== "INBOUND" && String(friends.settings(other).acceptInvites).toUpperCase() === "PRIVATE") {
      return sendError(res, 403, "errors.com.epicgames.friends.cannot_friend_due_to_target_settings",
        `Cannot send a friend request to ${other} due to their settings`, [other]);
    }
    if (friends.request(me, other)) announce(me, other, before);
    res.status(204).end();
  });

  router.delete([`${base}/friends/:accountId/:friendId`, `${v1}/:accountId/friends/:friendId`], requireAuth(tokens), requireOwnAccount, findOther("friendId"), (req, res) => {
    const entry = friends.remove(req.params.accountId, req.other.id);
    if (!entry) return sendError(res, 404, "errors.com.epicgames.friends.friendship_not_found", "You aren't friends");
    announce(req.params.accountId, req.other.id, entry);
    res.status(204).end();
  });

  router.get(`${base}/blocklist/:accountId`, requireAuth(tokens), requireOwnAccount, (req, res) => {
    res.json({ blockedUsers: listedBlocks(req.params.accountId) });
  });

  router.post([`${base}/blocklist/:accountId/:blockId`, `${v1}/:accountId/blocklist/:blockId`], requireAuth(tokens), requireOwnAccount, findOther("blockId"), (req, res) => {
    const entry = friends.block(req.params.accountId, req.other.id);
    xmpp.notify(req.params.accountId, `${apiObjects}.BlockListEntryAdded`, { accountId: req.other.id });
    if (entry) announce(req.params.accountId, req.other.id, entry);
    res.status(204).end();
  });

  router.delete([`${base}/blocklist/:accountId/:blockId`, `${v1}/:accountId/blocklist/:blockId`], requireAuth(tokens), requireOwnAccount, findOther("blockId"), (req, res) => {
    if (friends.unblock(req.params.accountId, req.other.id)) {
      xmpp.notify(req.params.accountId, `${apiObjects}.BlockListEntryRemoved`, { accountId: req.other.id });
    }
    res.status(204).end();
  });

  // The accounts the player recently played a match with (friends/store.js recentPlayers), blocked ones left out. Both
  // routes answer the array (12.00's QueryRecentPlayers wraps it as {"recentplayers": ...} itself).
  router.get([`${base}/list/:namespace/:accountId/recentPlayers`, `${v1}/:accountId/recent/:namespace`], requireAuth(tokens), requireOwnAccount, (req, res) => {
    const owner = req.params.accountId;
    res.json(friends.recentPlayers(owner).filter(({ accountId }) => !friends.isBlocked(owner, accountId)));
  });

  // The player's last interaction with each other account, 12.x's interactions service (FOnlineInteractionsMcp
  // QueryLastInteractions, LastInteractionsUrl /api/v1/`namespace/get, 12.21 0x...5E328C10; the account is the token's).
  // The reply is {interactions: [{fromAccountId, toAccountId, interactionType, happenedAt}]}, each with the player on one
  // side (HandleJSONResponse 0x...5E308CF0 drops one that isn't). The interactions Core records are the matches played
  // together (friends/store.js recentPlayers). happenedAt is a number, ms since 1970 (14.60 0xFB0110,
  // 15.00 0x142FF30 read it as one; a date string there reads 0, and the friends list says "played together -662,543,104s ago", CoreV2 #1245).
  // interactionType: the client's own names (15.00 0x1410540), GamePlayed for a match. 🟡 12.x's and 13.x's readers weren't checked.
  router.get("/api/v1/:namespace/get", requireAuth(tokens), (req, res) => {
    const owner = req.session.accountId;
    const played = owner ? friends.recentPlayers(owner).filter(({ accountId }) => !friends.isBlocked(owner, accountId)) : [];
    res.json({ interactions: played.map(({ accountId, lastPlayed }) => ({
      fromAccountId: owner, toAccountId: accountId, interactionType: "GamePlayed", happenedAt: Date.parse(lastPlayed)
    })) });
  });

  // 16.00 asks for the same as /api/v2/interactions/aggregated/`namespace/`id (its URL at 0x6D45480) and reads another body
  // (HandleJSONResponse 0x18D4730): {aggregatedInteractions: [{fromAccountId, toAccountId, latestInteraction:
  // {interactionType, happenedAt}}]}, happenedAt in milliseconds since 1970 (0x18D4630).
  router.get("/api/v2/interactions/aggregated/:namespace/:accountId", requireAuth(tokens), requireOwnAccount, (req, res) => {
    const owner = req.params.accountId;
    const played = friends.recentPlayers(owner).filter(({ accountId }) => !friends.isBlocked(owner, accountId));
    res.json({ aggregatedInteractions: played.map(({ accountId, lastPlayed }) => ({
      fromAccountId: owner, toAccountId: accountId, latestInteraction: { interactionType: "GamePlayed", happenedAt: Date.parse(lastPlayed) }
    })) });
  });

  // 11.10 (CL-9901083) moves the friends service to its v1 API: its exe no longer has 11.01's /api/public/friends, blocklist and
  // list routes but /api/v1/<id>/summary, /friends, /friends/<friend>, /friends/<friend>/alias, /blocklist, /blocklist/<block>
  // and /recent/<namespace> (FOnlineFriendsMcp's URLs, 0x62C120). ReadFriendsList is the summary (0x68D9C0): the arrays friends,
  // incoming, outgoing and suggested, of which each entry's accountId, created and alias are read (0x634260; connections, the
  // console accounts Epic's summary had, are none here). Requests, answers, removals and blocks are the older API's with the
  // account first, and the XMPP notices are unchanged (0x6710B0). The block list is an array here (0x67ABF0 wraps it in
  // {"blockedUsers": ...} itself), as are the recent players.
  const mutualFriends = (a, b) => {
    const own = new Set(friends.accepted(a));
    return friends.accepted(b).filter((id) => own.has(id)).length;
  };
  const friendSummary = (owner, { accountId, created, alias }) => ({ accountId, groups: [], mutual: mutualFriends(owner, accountId),
    alias: alias ?? "", note: "", favorite: false, created });
  const petitionSummary = (owner, { accountId, created }) => ({ accountId, mutual: mutualFriends(owner, accountId), favorite: false, created });
  const friendsOf = (owner) => listed(owner).filter(({ status }) => status === "ACCEPTED").map((entry) => friendSummary(owner, entry));
  const petitionsOf = (owner, wanted) => listed(owner).filter(({ status, direction }) => status === "PENDING" && direction === wanted)
    .map((entry) => petitionSummary(owner, entry));
  const blocklistOf = (owner) => listedBlocks(owner).map((accountId) => ({ accountId }));

  router.get(`${v1}/:accountId/summary`, requireAuth(tokens), requireOwnAccount, (req, res) => {
    const me = req.params.accountId;
    res.json({ friends: friendsOf(me), incoming: petitionsOf(me, "INBOUND"), outgoing: petitionsOf(me, "OUTBOUND"), suggested: [],
      blocklist: blocklistOf(me), settings: friends.settings(me), limitsReached: { incoming: false, outgoing: false, accepted: false } });
  });

  router.get(`${v1}/:accountId/friends`, requireAuth(tokens), requireOwnAccount, (req, res) => res.json(friendsOf(req.params.accountId)));
  router.get(`${v1}/:accountId/friends/:friendId`, requireAuth(tokens), requireOwnAccount, findOther("friendId"), (req, res) => {
    const entry = friends.get(req.params.accountId, req.other.id);
    if (entry?.status !== "ACCEPTED") return sendError(res, 404, "errors.com.epicgames.friends.friendship_not_found", "You aren't friends");
    res.json(friendSummary(req.params.accountId, { accountId: req.other.id, ...entry }));
  });
  router.get(`${v1}/:accountId/incoming`, requireAuth(tokens), requireOwnAccount, (req, res) => res.json(petitionsOf(req.params.accountId, "INBOUND")));
  router.get(`${v1}/:accountId/outgoing`, requireAuth(tokens), requireOwnAccount, (req, res) => res.json(petitionsOf(req.params.accountId, "OUTBOUND")));
  router.get(`${v1}/:accountId/blocklist`, requireAuth(tokens), requireOwnAccount, (req, res) => res.json(blocklistOf(req.params.accountId)));

  // Friend nicknames (Update v11.10: "you can now assign them a Nickname of your choice! Nicknames you set are only visible to
  // you"): PUT with the nickname as a text/plain body (SetFriendAlias, 0x69DDD0), DELETE to take it off (DeleteFriendAlias,
  // 0x64B950); the next summary has it as the friend's alias. One Epic's service refused comes back as
  // errors.com.epicgames.validation.validation_failed with validationFailures.alias {errorCode, errorMessage}, which the
  // client shows (0x69EB40). 🟡 3 to 16 letters, digits, spaces, dashes, underscores and dots: Epic's service's own rule as
  // its API is documented by others; the client's limits are its SocialSettings' (MinNicknameLength, MaxNicknameLength).
  const aliasPattern = /^[\p{L}\p{M}\p{N} ._-]{3,16}$/u;
  router.put(`${v1}/:accountId/friends/:friendId/alias`, requireAuth(tokens), requireOwnAccount, findOther("friendId"),
    express.text({ type: () => true, limit: "4kb" }), (req, res) => {
      const alias = String(typeof req.body === "string" ? req.body : "").trim();
      if (!aliasPattern.test(alias)) {
        const errorMessage = "Nicknames are 3 to 16 letters, numbers, spaces, dashes, underscores and dots.";
        return res.status(400).json({ errorCode: "errors.com.epicgames.validation.validation_failed", errorMessage: "Validation Failed. Invalid fields were [alias]",
          validationFailures: { alias: { fieldName: "alias", errorMessage, errorCode: "errors.com.epicgames.validation.invalid_alias", invalidValue: alias } } });
      }
      if (!friends.setAlias(req.params.accountId, req.other.id, alias)) {
        return sendError(res, 404, "errors.com.epicgames.friends.friendship_not_found", "You aren't friends");
      }
      res.status(204).end();
    });
  router.delete(`${v1}/:accountId/friends/:friendId/alias`, requireAuth(tokens), requireOwnAccount, findOther("friendId"), (req, res) => {
    if (!friends.setAlias(req.params.accountId, req.other.id, null)) {
      return sendError(res, 404, "errors.com.epicgames.friends.friendship_not_found", "You aren't friends");
    }
    res.status(204).end();
  });

  // When each of the account's friends was last online: 11.10's presence service (FOnlinePresenceMcp's LastOnlineUrl,
  // /presence/api/v1/<namespace>/<id>/last-online, QueryLastOnline 0x6E0500), an object of arrays by friend, of which the client
  // reads last_online, ISO 8601 (0x6E0BD0). It is the end of the friend's last game connection (accounts' lastOnline), the
  // last login for an account from before that was kept; now for one that is online.
  xmpp?.watchOnline?.((accountId) => {
    const account = xmpp.isOnline(accountId) ? null : accounts.get(accountId);
    if (account) accounts.recordLastOnline(account);
  });
  router.get("/presence/api/v1/:namespace/:accountId/last-online", requireAuth(tokens), requireOwnAccount, (req, res) => {
    const lastOnline = (id) => (xmpp.isOnline(id) ? new Date().toISOString() : accounts.get(id)?.lastOnline ?? accounts.get(id)?.lastLogin);
    res.json(Object.fromEntries(friends.accepted(req.params.accountId).filter(lastOnline).map((id) => [id, [{ last_online: lastOnline(id) }]])));
  });

  // Presence subscriptions, 12.x's presence service (FOnlinePresenceMcp, 12.21 strings 0x...62FE6960-6B60): Subscribe and
  // Unsubscribe are POST and DELETE /presence/api/v1/_/<id>/subscriptions/<otherId> (the reply isn't read, 0x...5E34C110);
  // QuerySubscriptions is GET /presence/api/v1/_/<id>/subscriptions, an array the client wraps as {"subscriptions": ...}
  // and reads account_id from each entry (0x...5E3334C0); QueryNudgedSubscription is GET /presence/api/v1/<namespace>/<id>/
  // subscriptions/nudged, an array it wraps as {"nudges": ...} and reads account_Id from (0x...5E32E570; FJsonObject's
  // field names aren't case-sensitive), and SendSubscriptionNudge POSTs .../subscriptions/nudged/<otherId>. 12.x's lobby
  // queries both at login (the live log, 2026-12-10: their 404s right after last-online).
  // 🟡 Whose nudges the nudged list holds isn't in the client: the accounts the owner nudged, so the lobby knows which it
  // already nudged. The XMPP SUBSCRIBE/UNSUBSCRIBE notifications (com.epicgames.social.presence.notification.v1.*) aren't sent:
  // their payload beyond sub_id and pub_id isn't known.
  const presence = "/presence/api/v1/:namespace/:accountId";
  const subscriptionTarget = (req, res, next) => {
    req.other = accounts.get(req.params.otherId);
    if (!req.other) {
      return sendError(res, 404, "errors.com.epicgames.account.account_not_found", `Sorry, we couldn't find an account for ${req.params.otherId}`);
    }
    next();
  };
  router.get(`${presence}/subscriptions`, requireAuth(tokens), requireOwnAccount, (req, res) => {
    res.json(friends.subscriptions(req.params.accountId).map((id) => ({ account_id: id })));
  });
  // QuerySubscriptionSettings and UpdateSubscriptionSettings (12.30, Core-Backend #564): GetSubscriptionSettingsUrl and
  // SetSubscriptionSettingsUrl are both /presence/api/v1/_/`id/settings/subscriptions, an FFriendSubscriptionSettings
  // {"broadcast": {"enabled": bool}} (21.40 PDB: EnableBroadcast, an FFriendsSubscriptonSettingsBroadcast; the JSON keys are
  // 12.30's strings beside the presence service's). The lobby queries it at login. 🟡 The update's verb wasn't read from the
  // exe: PUT, POST and PATCH all set it. The XMPP SETTINGS_UPDATE notification isn't sent: its payload isn't known.
  const updateSubscriptionSettings = (req, res) => {
    const enabled = req.body?.broadcast?.enabled;
    if (typeof enabled !== "boolean") {
      return sendError(res, 400, "errors.com.epicgames.validation.validation_failed", "broadcast.enabled must be a boolean");
    }
    res.json(friends.setSubscriptionSettings(req.params.accountId, enabled));
  };
  router.route(`${presence}/settings/subscriptions`)
    .get(requireAuth(tokens), requireOwnAccount, (req, res) => res.json(friends.subscriptionSettings(req.params.accountId)))
    .put(requireAuth(tokens), requireOwnAccount, updateSubscriptionSettings)
    .post(requireAuth(tokens), requireOwnAccount, updateSubscriptionSettings)
    .patch(requireAuth(tokens), requireOwnAccount, updateSubscriptionSettings);
  router.route(`${presence}/subscriptions/nudged`)
    .get(requireAuth(tokens), requireOwnAccount, (req, res) => {
      res.json(friends.nudged(req.params.accountId).map((id) => ({ account_id: id })));
    });
  router.post(`${presence}/subscriptions/nudged/:otherId`, requireAuth(tokens), requireOwnAccount, subscriptionTarget, (req, res) => {
    friends.nudge(req.params.accountId, req.other.id);
    res.status(204).end();
  });
  // BroadcastSubscription (12.30): POST /presence/api/v1/<namespace>/<id>/subscriptions/broadcast (BroadcastSubscriptionUrl;
  // 12.30 FOnlinePresenceMcp 0x...91F1C5ED0, no body), sent by UAthenaUIStateWidget_Frontend::FlowStep_NotifyInterestedUsers
  // (0x...923104880) when the player's NotifyUsersWhenPlaying is on: it asks the service to tell the player's subscribers
  // that they are playing. The completion (0x...91F1C67B0) reads only success; the subscriptions/:otherId route below
  // took "broadcast" for an account and answered account_not_found ("MCP: Broadcast Subscription request failed", 12.30
  // client logs of CoreV2 #1116/#1120). Turned off in the subscription settings, nothing is broadcast; the reply is the
  // same. 🟡 The subscribers aren't notified: the client has no notification type for it (only SUBSCRIBE, UNSUBSCRIBE and
  // SETTINGS_UPDATE), so its payload isn't known.
  router.post(`${presence}/subscriptions/broadcast`, requireAuth(tokens), requireOwnAccount, (req, res) => {
    res.status(204).end();
  });
  router.route(`${presence}/subscriptions/:otherId`)
    .post(requireAuth(tokens), requireOwnAccount, subscriptionTarget, (req, res) => {
      friends.subscribe(req.params.accountId, req.other.id);
      res.status(204).end();
    })
    .delete(requireAuth(tokens), requireOwnAccount, subscriptionTarget, (req, res) => {
      friends.unsubscribe(req.params.accountId, req.other.id);
      res.status(204).end();
    });

  // The friends settings the client's Social Privacy screen reads and writes (OnlineSubsystemMcp's FOnlineFriendsMcp
  // QueryFriendSettings / UpdateFriendSettings): Epic's friends service answers GET and PUT /friends/api/v1/<accountId>/
  // settings with a FriendsSettings object, and the one field its reply deserializes is acceptInvites (6.22's
  // FriendSettingsMcp reads it, 0x4F82B0; the requests are built from /api/v1/`id/settings, 0x3836270). Its value is kept
  // as the client sends it: the options are the client's Social Privacy screen's, and a build must not be refused a value
  // Epic's own service accepted. "PRIVATE" refuses new friend requests (the request route above).
  router.get(`${v1}/:accountId/settings`, requireAuth(tokens), requireOwnAccount, (req, res) => {
    res.json(friends.settings(req.params.accountId));
  });

  router.put(`${v1}/:accountId/settings`, requireAuth(tokens), requireOwnAccount, (req, res) => {
    const acceptInvites = req.body?.acceptInvites;
    if (typeof acceptInvites !== "string" || acceptInvites.length === 0 || acceptInvites.length > 64) {
      return sendError(res, 400, "errors.com.epicgames.validation.validation_failed",
        "acceptInvites must be a string of 1 to 64 characters");
    }
    res.json(friends.setSettings(req.params.accountId, acceptInvites));
  });

  return router;
}
