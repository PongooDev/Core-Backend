import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { dedicatedServerToken, del, get, post, put, send, startBackend, userLogin } from "./helpers.js";
import { login } from "./xmpp-client.js";

const friendsUrl = (id, other = "") => `/friends/api/public/friends/${id}${other ? `/${other}` : ""}`;
const apiObjects = "com.epicgames.friends.core.apiobjects";

// Two players, each logged in over HTTP and connected to XMPP with their presence sent.
async function players(port) {
  const result = [];
  for (const name of ["FriendOne", "FriendTwo"]) {
    const account = await userLogin(port, name);
    const xmpp = await login(port, account.accountId, account.token);
    xmpp.client.send(`<presence><status>{"Status":"${name} online"}</status></presence>`);
    result.push({ ...account, ...xmpp });
  }
  return result;
}

// The next friends notification: a message from xmpp-admin whose body is {type, payload, timestamp}.
async function notification(client, type) {
  const message = await client.next((stanza) => stanza.name === "message" && stanza.attrs.from.startsWith("xmpp-admin@"));
  assert.equal(message.attrs.type, undefined, "not type=chat, which the client's messages module skips");
  const body = JSON.parse(message.child("body").text());
  assert.equal(body.type, `${apiObjects}.${type}`);
  assert.ok(Date.parse(body.timestamp));
  return body.payload;
}

test("a friend request, its acceptance and a removal reach both players, with presence following", async () => {
  const backend = await startBackend();
  try {
    const [one, two] = await players(backend.port);

    assert.equal((await post(backend.port, friendsUrl(one.accountId, two.accountId), one.token)).status, 204);
    // Each friend as Epic's service had it, with when the request was made (the client reads created, #398).
    const pending = (await get(backend.port, `${friendsUrl(one.accountId)}?includePending=true`, one.token)).body;
    const created = pending[0]?.created;
    assert.ok(Date.parse(created) && new Date(created).toISOString() === created, "created is ISO 8601");
    assert.deepEqual(pending, [{ accountId: two.accountId, status: "PENDING", direction: "OUTBOUND", created, favorite: false }]);
    assert.deepEqual((await get(backend.port, `${friendsUrl(two.accountId)}?includePending=true`, two.token)).body,
      [{ accountId: one.accountId, status: "PENDING", direction: "INBOUND", created, favorite: false }]);
    assert.deepEqual((await get(backend.port, friendsUrl(two.accountId), two.token)).body, []);
    assert.deepEqual(await notification(two.client, "Friend"), { accountId: one.accountId, status: "PENDING", direction: "INBOUND", created, favorite: false });
    assert.deepEqual(await notification(one.client, "Friend"), { accountId: two.accountId, status: "PENDING", direction: "OUTBOUND", created, favorite: false });
    await two.client.nothing((stanza) => stanza.name === "presence");

    // A second request is refused as Epic's service did (friend_request_already_sent); the other side asking back accepts.
    const repeated = await post(backend.port, friendsUrl(one.accountId, two.accountId), one.token);
    assert.equal(repeated.status, 409);
    assert.equal(repeated.body.errorCode, "errors.com.epicgames.friends.friend_request_already_sent");
    assert.equal((await post(backend.port, friendsUrl(two.accountId, one.accountId), two.token)).status, 204);
    assert.deepEqual(await notification(one.client, "Friend"), { accountId: two.accountId, status: "ACCEPTED", direction: "OUTBOUND", created, favorite: false });
    assert.deepEqual(await notification(two.client, "Friend"), { accountId: one.accountId, status: "ACCEPTED", direction: "INBOUND", created, favorite: false });
    assert.deepEqual((await get(backend.port, friendsUrl(one.accountId), one.token)).body,
      [{ accountId: two.accountId, status: "ACCEPTED", direction: "OUTBOUND", created, favorite: false }]);

    // Friends see each other's presence from then on.
    const seen = await two.client.next((stanza) => stanza.name === "presence");
    assert.deepEqual([seen.attrs.from, seen.child("status").text()], [one.jid, `{"Status":"FriendOne online"}`]);
    assert.equal((await one.client.next((stanza) => stanza.name === "presence")).attrs.from, two.jid);

    assert.equal((await del(backend.port, friendsUrl(two.accountId, one.accountId), two.token)).status, 204);
    assert.deepEqual(await notification(one.client, "FriendRemoval"), { accountId: two.accountId, reason: "DELETED" });
    assert.deepEqual(await notification(two.client, "FriendRemoval"), { accountId: one.accountId, reason: "DELETED" });
    assert.equal((await one.client.next((stanza) => stanza.name === "presence")).attrs.type, "unavailable");
    assert.deepEqual((await get(backend.port, `${friendsUrl(one.accountId)}?includePending=true`, one.token)).body, []);
    assert.equal((await del(backend.port, friendsUrl(two.accountId, one.accountId), two.token)).status, 404);

    one.client.close();
    two.client.close();
  } finally {
    backend.close();
  }
});

test("a rejected request is REJECTED, a blocked player can't send one, and unblocking lets them", async () => {
  const backend = await startBackend();
  try {
    const [one, two] = await players(backend.port);
    await post(backend.port, friendsUrl(one.accountId, two.accountId), one.token);
    await notification(one.client, "Friend");
    await notification(two.client, "Friend");
    await del(backend.port, friendsUrl(two.accountId, one.accountId), two.token);
    assert.deepEqual(await notification(one.client, "FriendRemoval"), { accountId: two.accountId, reason: "REJECTED" });
    assert.deepEqual(await notification(two.client, "FriendRemoval"), { accountId: one.accountId, reason: "REJECTED" });
    await one.client.nothing((stanza) => stanza.name === "presence");

    const blockUrl = `/friends/api/public/blocklist/${two.accountId}/${one.accountId}`;
    assert.equal((await post(backend.port, blockUrl, two.token)).status, 204);
    assert.deepEqual(await notification(two.client, "BlockListEntryAdded"), { accountId: one.accountId });
    assert.deepEqual((await get(backend.port, `/friends/api/public/blocklist/${two.accountId}`, two.token)).body, { blockedUsers: [one.accountId] });
    const refused = await post(backend.port, friendsUrl(one.accountId, two.accountId), one.token);
    assert.equal(refused.status, 403);
    assert.equal(refused.body.errorCode, "errors.com.epicgames.friends.cannot_friend_blocked_account");

    assert.equal((await del(backend.port, blockUrl, two.token)).status, 204);
    assert.deepEqual(await notification(two.client, "BlockListEntryRemoved"), { accountId: one.accountId });
    assert.equal((await post(backend.port, friendsUrl(one.accountId, two.accountId), one.token)).status, 204);

    // Nobody can befriend themselves or someone who doesn't exist.
    assert.equal((await post(backend.port, friendsUrl(one.accountId, one.accountId), one.token)).status, 400);
    assert.equal((await post(backend.port, friendsUrl(one.accountId, "0".repeat(32)), one.token)).status, 404);
    one.client.close();
    two.client.close();
  } finally {
    backend.close();
  }
});

test("players are found by display name, and several at once by id", async () => {
  const backend = await startBackend();
  try {
    const one = await userLogin(backend.port, "LookupOne");
    const two = await userLogin(backend.port, "LookupTwo");
    const byName = await get(backend.port, "/account/api/public/account/displayName/lookuptwo", one.token);
    assert.deepEqual([byName.body.id, byName.body.displayName], [two.accountId, "LookupTwo"]);
    assert.equal((await get(backend.port, "/account/api/public/account/displayName/Nobody", one.token)).status, 404);
    const persona = await get(backend.port, "/persona/api/public/account/lookup?q=lookuptwo", one.token);
    assert.deepEqual([persona.body.id, persona.body.displayName], [two.accountId, "LookupTwo"]);
    assert.equal((await get(backend.port, "/persona/api/public/account/lookup?q=Nobody", one.token)).status, 404);

    const many = await get(backend.port, `/account/api/public/account?accountId=${one.accountId}&accountId=${two.accountId}&accountId=${"0".repeat(32)}`, one.token);
    assert.deepEqual(many.body.map((account) => account.displayName), ["LookupOne", "LookupTwo"]);
  } finally {
    backend.close();
  }
});

test("the friends settings Epic's client reads and writes are served and kept", async () => {
  const backend = await startBackend();
  let reloaded;
  try {
    const one = await userLogin(backend.port, "SettingsOne");
    const two = await userLogin(backend.port, "SettingsTwo");
    const url = (id) => `/friends/api/v1/${id}/settings`;

    // An account that never changed them accepts invites from anyone, as Epic's service answered.
    assert.deepEqual((await get(backend.port, url(one.accountId), one.token)).body, { acceptInvites: "public" });

    // The client's Social Privacy value comes back as sent, from the PUT and from the next GET.
    const saved = await put(backend.port, url(one.accountId), one.token, { acceptInvites: "friends" });
    assert.equal(saved.status, 200);
    assert.deepEqual(saved.body, { acceptInvites: "friends" });
    assert.deepEqual((await get(backend.port, url(one.accountId), one.token)).body, { acceptInvites: "friends" });

    // Only the account itself may read or change them.
    assert.equal((await get(backend.port, url(one.accountId), two.token)).status, 403);
    const refused = await put(backend.port, url(one.accountId), two.token, { acceptInvites: "public" });
    assert.equal(refused.status, 403);
    assert.equal(refused.body.errorCode, "errors.com.epicgames.common.missing_permission");

    // The field is required and has to be a string: a validation failure, as Epic's service answered.
    assert.equal((await put(backend.port, url(one.accountId), one.token, {})).status, 400);
    const wrong = await put(backend.port, url(one.accountId), one.token, { acceptInvites: 42 });
    assert.equal(wrong.status, 400);
    assert.equal(wrong.body.errorCode, "errors.com.epicgames.validation.validation_failed");

    // A backend started on the same data reads what was saved.
    reloaded = await startBackend({ dataDir: backend.dataDir });
    const again = await userLogin(reloaded.port, "SettingsOne");
    assert.deepEqual((await get(reloaded.port, url(again.accountId), again.token)).body, { acceptInvites: "friends" });
  } finally {
    reloaded?.close();
    backend.close();
  }
});

// 11.10 (CL-9901083) asks the friends service's v1 API: the summary in place of the friends list, nicknames, its own block list.
test("11.10's friends v1 API: the summary, a request and its answer, a nickname only its giver sees, the block list", async () => {
  const backend = await startBackend();
  try {
    const { port } = backend;
    const [one, two] = await players(port);
    const v1 = (id, rest) => `/friends/api/v1/${id}/${rest}`;
    const summary = async (who) => (await get(port, v1(who.accountId, "summary"), who.token)).body;
    const empty = { friends: [], incoming: [], outgoing: [], suggested: [], blocklist: [], settings: { acceptInvites: "public" },
      limitsReached: { incoming: false, outgoing: false, accepted: false } };
    assert.deepEqual(await summary(one), empty);

    assert.equal((await post(port, v1(one.accountId, `friends/${two.accountId}`), one.token)).status, 204);
    const [asked] = (await summary(two)).incoming;
    assert.deepEqual(asked, { accountId: one.accountId, mutual: 0, favorite: false, created: asked.created });
    assert.ok(Date.parse(asked.created));
    assert.deepEqual((await summary(one)).outgoing, [{ ...asked, accountId: two.accountId }]);
    assert.equal((await notification(two.client, "Friend")).direction, "INBOUND");

    const alias = (value, who = one, other = two) => send({ host: "127.0.0.1", port, method: "PUT", path: v1(who.accountId, `friends/${other.accountId}/alias`),
      headers: { Authorization: `bearer ${who.token}`, "Content-Type": "text/plain" } }, value);
    assert.equal((await alias("Storm Friend")).status, 404, "not friends yet");
    assert.equal((await post(port, v1(two.accountId, `friends/${one.accountId}`), two.token)).status, 204);
    const friend = { accountId: two.accountId, groups: [], mutual: 0, alias: "", note: "", favorite: false, created: asked.created };
    assert.deepEqual(await summary(one), { ...empty, friends: [friend] });
    assert.deepEqual((await get(port, v1(one.accountId, "friends"), one.token)).body, [friend]);

    assert.equal((await alias("Storm Friend")).status, 204);
    assert.equal((await summary(one)).friends[0].alias, "Storm Friend");
    assert.equal((await summary(two)).friends[0].alias, "", "only its giver sees it");
    const refused = await alias("<b>");
    assert.deepEqual([refused.status, refused.body.errorCode, typeof refused.body.validationFailures.alias.errorMessage],
      [400, "errors.com.epicgames.validation.validation_failed", "string"]);
    assert.equal((await del(port, v1(one.accountId, `friends/${two.accountId}/alias`), one.token)).status, 204);
    assert.equal((await summary(one)).friends[0].alias, "");
    assert.equal((await alias("Storm Friend", one, { accountId: "0123456789abcdef0123456789abcdef" })).status, 404);

    const lastOnline = async () => (await get(port, `/presence/api/v1/Fortnite/${one.accountId}/last-online`, one.token)).body;
    assert.ok(Date.parse((await lastOnline())[two.accountId][0].last_online));

    assert.equal((await post(port, v1(one.accountId, `blocklist/${two.accountId}`), one.token)).status, 204);
    assert.deepEqual(await summary(one), { ...empty, blocklist: [{ accountId: two.accountId }] });
    assert.deepEqual((await get(port, v1(one.accountId, "blocklist"), one.token)).body, [{ accountId: two.accountId }]);
    assert.deepEqual(await lastOnline(), {});
    assert.equal((await del(port, v1(one.accountId, `blocklist/${two.accountId}`), one.token)).status, 204);
    assert.deepEqual((await get(port, v1(one.accountId, "recent/Fortnite"), one.token)).body, []);
    assert.equal((await get(port, v1(one.accountId, "summary"), two.token)).status, 403, "only one's own");
  } finally {
    backend.close();
  }
});

// Recent Players (FOnlineFriendsMcp's QueryRecentPlayers, {accountId, lastPlayed}): the squad mates of the matches
// recorded, newest first, on both routes; a solo match and a blocked player add nothing.
test("Recent Players lists the squad mates of the player's recorded matches", async () => {
  const backend = await startBackend();
  const { port } = backend;
  try {
    const [one, two, three, four] = await Promise.all(["RecentA", "RecentB", "RecentC", "RecentD"].map((name) => userLogin(port, name)));
    const dedicated = await dedicatedServerToken(port);
    const record = (playlistId, matchId, results) => post(port, "/fortnite/api/game/v2/battleroyale/recordresults", dedicated, { playlistId, matchId, results });
    const recent = async (path) => (await get(port, path, one.token)).body;
    const v1 = `/friends/api/v1/${one.accountId}/recent/fortnite`;
    const old = `/friends/api/public/list/fortnite/${one.accountId}/recentPlayers`;
    assert.deepEqual(await recent(v1), []);

    assert.equal((await record(2, "recent-solo", [{ accountId: one.accountId, place: 3, kills: 0, secondsAlive: 60 },
      { accountId: two.accountId, place: 4, kills: 0, secondsAlive: 60 }])).status, 200);
    assert.deepEqual(await recent(v1), []);

    await record(10, "recent-duo", [{ accountId: one.accountId, place: 2, kills: 0, secondsAlive: 600 },
      { accountId: two.accountId, place: 2, kills: 0, secondsAlive: 600 }, { accountId: four.accountId, place: 5, kills: 0, secondsAlive: 300 }]);
    await new Promise((resolve) => setTimeout(resolve, 5));
    await record(9, "recent-squad", [{ accountId: one.accountId, place: 1, kills: 0, secondsAlive: 900 },
      { accountId: three.accountId, place: 1, kills: 0, secondsAlive: 900 }]);
    const listed = await recent(v1);
    assert.deepEqual(listed.map(({ accountId }) => accountId), [three.accountId, two.accountId]);
    assert.ok(listed.every(({ lastPlayed }) => Date.parse(lastPlayed) > 0));
    assert.deepEqual(await recent(old), listed);

    assert.equal((await post(port, `/friends/api/v1/${one.accountId}/blocklist/${three.accountId}`, one.token)).status, 204);
    assert.deepEqual((await recent(v1)).map(({ accountId }) => accountId), [two.accountId]);
  } finally {
    backend.close();
  }
});

test("12.00's friend request refusals: declined by the other's settings, already sent, already friends", async () => {
  const backend = await startBackend();
  try {
    const one = await userLogin(backend.port, "DeclineOne");
    const two = await userLogin(backend.port, "DeclineTwo");
    const v1 = (id, other) => `/friends/api/v1/${id}/friends/${other}`;
    // 12.00's toggle sends PRIVATE to decline requests: a new request is refused with the code the client calls AutoDeclined.
    assert.equal((await put(backend.port, `/friends/api/v1/${two.accountId}/settings`, two.token, { acceptInvites: "PRIVATE" })).status, 200);
    const declined = await post(backend.port, v1(one.accountId, two.accountId), one.token);
    assert.equal(declined.status, 403);
    assert.equal(declined.body.errorCode, "errors.com.epicgames.friends.cannot_friend_due_to_target_settings");
    // The one who declines may still send one, and the other's answer to it makes the friendship.
    assert.equal((await post(backend.port, v1(two.accountId, one.accountId), two.token)).status, 204);
    const again = await post(backend.port, v1(two.accountId, one.accountId), two.token);
    assert.equal(again.status, 409);
    assert.equal(again.body.errorCode, "errors.com.epicgames.friends.friend_request_already_sent");
    assert.equal((await post(backend.port, v1(one.accountId, two.accountId), one.token)).status, 204);
    const duplicate = await post(backend.port, v1(one.accountId, two.accountId), one.token);
    assert.equal(duplicate.status, 409);
    assert.equal(duplicate.body.errorCode, "errors.com.epicgames.friends.duplicate_friendship");
    // PUBLIC takes requests again.
    const three = await userLogin(backend.port, "DeclineThree");
    assert.equal((await put(backend.port, `/friends/api/v1/${two.accountId}/settings`, two.token, { acceptInvites: "PUBLIC" })).status, 200);
    assert.equal((await post(backend.port, v1(three.accountId, two.accountId), three.token)).status, 204);
  } finally {
    backend.close();
  }
});

// 12.x's presence subscriptions (FOnlinePresenceMcp): the lobby queries both lists at login; Subscribe/Unsubscribe and
// SendSubscriptionNudge change them, kept through a restart.
test("12.x presence subscriptions and nudges answer the account's own lists", async () => {
  const backend = await startBackend();
  let restarted = null;
  try {
    const { port } = backend;
    const [one, two, three] = await Promise.all(["SubOne", "SubTwo", "SubThree"].map((name) => userLogin(port, name)));
    const subs = `/presence/api/v1/_/${one.accountId}/subscriptions`;
    const nudged = `/presence/api/v1/Fortnite/${one.accountId}/subscriptions/nudged`;
    assert.deepEqual((await get(port, subs, one.token)).body, []);
    assert.deepEqual((await get(port, nudged, one.token)).body, []);
    assert.equal((await get(port, subs, two.token)).status, 403);

    assert.equal((await post(port, `${subs}/${two.accountId}`, one.token)).status, 204);
    assert.equal((await post(port, `${subs}/${three.accountId}`, one.token)).status, 204);
    assert.equal((await post(port, `${subs}/${two.accountId}`, one.token)).status, 204);
    assert.equal((await post(port, `${subs}/0123456789abcdef0123456789abcdef`, one.token)).status, 404);
    assert.equal((await del(port, `${subs}/${three.accountId}`, one.token)).status, 204);
    assert.equal((await post(port, `${nudged}/${three.accountId}`, one.token)).status, 204);

    restarted = await backend.restart();
    const again = await userLogin(restarted.port, "SubOne");
    assert.deepEqual((await get(restarted.port, subs, again.token)).body, [{ account_id: two.accountId }]);
    assert.deepEqual((await get(restarted.port, nudged, again.token)).body, [{ account_id: three.accountId }]);
  } finally {
    (restarted ?? backend).close();
  }
});

// 12.30's presence subscription settings (Core-Backend #564): FFriendSubscriptionSettings {broadcast: {enabled}}, the account's own,
// kept through a restart.
test("12.30 presence subscription settings answer and keep the account's own broadcast setting", async () => {
  const backend = await startBackend();
  let restarted = null;
  try {
    const { port } = backend;
    const [one, two] = await Promise.all(["SubSetOne", "SubSetTwo"].map((name) => userLogin(port, name)));
    const url = `/presence/api/v1/_/${one.accountId}/settings/subscriptions`;
    assert.deepEqual((await get(port, url, one.token)).body, { broadcast: { enabled: true } });
    assert.equal((await get(port, url, two.token)).status, 403);
    assert.equal((await get(port, url)).status, 401);
    assert.deepEqual((await put(port, url, one.token, { broadcast: { enabled: false } })).body, { broadcast: { enabled: false } });
    assert.equal((await put(port, url, one.token, { broadcast: { enabled: "no" } })).status, 400);
    assert.equal((await put(port, url, two.token, { broadcast: { enabled: true } })).status, 403);
    assert.deepEqual((await get(port, `/presence/api/v1/_/${two.accountId}/settings/subscriptions`, two.token)).body, { broadcast: { enabled: true } });

    restarted = await backend.restart();
    const again = await userLogin(restarted.port, "SubSetOne");
    assert.deepEqual((await get(restarted.port, url, again.token)).body, { broadcast: { enabled: false } });
    assert.deepEqual((await post(restarted.port, url, again.token, { broadcast: { enabled: true } })).body, { broadcast: { enabled: true } });
  } finally {
    (restarted ?? backend).close();
  }
});

// 12.30's BroadcastSubscription: POST .../subscriptions/broadcast is the account's own request, not a subscription to an
// account called "broadcast" (it answered account_not_found), and leaves the account's subscriptions as they were.
test("12.30 broadcast subscription is accepted for the account's own id and subscribes to nobody", async () => {
  const backend = await startBackend();
  try {
    const { port } = backend;
    const [one, two] = await Promise.all(["BroadOne", "BroadTwo"].map((name) => userLogin(port, name)));
    const subs = `/presence/api/v1/_/${one.accountId}/subscriptions`;
    const broadcast = `/presence/api/v1/Fortnite/${one.accountId}/subscriptions/broadcast`;
    assert.equal((await post(port, `${subs}/${two.accountId}`, one.token)).status, 204);
    assert.equal((await post(port, broadcast, one.token)).status, 204);
    assert.equal((await post(port, broadcast, two.token)).status, 403);
    assert.equal((await post(port, broadcast)).status, 401);
    assert.deepEqual((await get(port, subs, one.token)).body, [{ account_id: two.accountId }]);
    // Turned off in the settings, the request still succeeds.
    await put(port, `/presence/api/v1/_/${one.accountId}/settings/subscriptions`, one.token, { broadcast: { enabled: false } });
    assert.equal((await post(port, broadcast, one.token)).status, 204);
  } finally {
    backend.close();
  }
});

// 12.x's interactions service (FOnlineInteractionsMcp QueryLastInteractions, GET /api/v1/<namespace>/get): the player's
// matches played together, each from the player's side.
test("12.x last interactions are the token's account's matches played together", async () => {
  const backend = await startBackend();
  const { port } = backend;
  try {
    const [one, two] = await Promise.all(["InteractOne", "InteractTwo"].map((name) => userLogin(port, name)));
    assert.deepEqual((await get(port, "/api/v1/Fortnite/get", one.token)).body, { interactions: [] });
    assert.equal((await get(port, "/api/v1/Fortnite/get")).status, 401);

    const dedicated = await dedicatedServerToken(port);
    await post(port, "/fortnite/api/game/v2/battleroyale/recordresults", dedicated, { playlistId: 10, matchId: "interact-duo", results: [
      { accountId: one.accountId, place: 1, kills: 0, secondsAlive: 600 }, { accountId: two.accountId, place: 1, kills: 0, secondsAlive: 600 }] });
    const { interactions } = (await get(port, "/api/v1/Fortnite/get", one.token)).body;
    assert.equal(interactions.length, 1);
    const [entry] = interactions;
    assert.equal(entry.fromAccountId, one.accountId);
    assert.equal(entry.toAccountId, two.accountId);
    assert.equal(entry.interactionType, "GamePlayed");
    // Milliseconds since 1970: a date string read as 0, "played together -662,543,104s ago" (CoreV2 #1245).
    assert.equal(typeof entry.happenedAt, "number");
    assert.ok(Math.abs(Date.now() - entry.happenedAt) < 600000);

    // 16.00's body for the same.
    const latest = `/api/v2/interactions/aggregated/Fortnite/${one.accountId}`;
    assert.deepEqual((await get(port, latest, one.token)).body, { aggregatedInteractions: [{ fromAccountId: one.accountId, toAccountId: two.accountId,
      latestInteraction: { interactionType: "GamePlayed", happenedAt: entry.happenedAt } }] });
    assert.equal((await get(port, latest, two.token)).status, 403);
  } finally {
    backend.close();
  }
});

// A crash or power cut can leave an account's friends.json damaged (Core-Launcher #34).
test("a player's damaged friends.json leaves their friends' summary, the user search and the match report working", async () => {
  let backend = await startBackend();
  try {
    const [one, two, three] = await Promise.all(["DamagedA", "DamagedB", "DamagedC"].map((name) => userLogin(backend.port, name)));
    for (const [from, to] of [[one, two], [two, one]]) {
      assert.equal((await post(backend.port, friendsUrl(from.accountId, to.accountId), from.token)).status, 204);
    }
    const file = path.join(backend.dataDir, "accounts", two.accountId, "friends.json");
    backend = await backend.restart({ beforeStart: () => fs.writeFileSync(file, "{\"friends\": {") });
    const { port } = backend;

    const summary = await get(port, `/friends/api/v1/${one.accountId}/summary`, one.token);
    assert.deepEqual([summary.status, summary.body.friends?.map(({ accountId, mutual }) => [accountId, mutual])], [200, [[two.accountId, 0]]]);
    const found = await get(port, "/api/v1/search?prefix=damaged&platform=epic", one.token);
    assert.deepEqual([found.status, found.body.map?.(({ accountId }) => accountId)], [200, [two.accountId, three.accountId]]);

    const report = await post(port, "/fortnite/api/game/v2/battleroyale/recordresults", await dedicatedServerToken(port), { playlistId: 9, matchId: "damaged-squad",
      results: [two, three].map(({ accountId }) => ({ accountId, place: 2, kills: 0, secondsAlive: 600 })) });
    assert.equal(report.status, 200);
    assert.deepEqual((await get(port, `/friends/api/v1/${three.accountId}/recent/fortnite`, three.token)).body.map(({ accountId }) => accountId), [two.accountId]);

    // Their own list is empty and works again, and the damaged file is still there.
    const own = await get(port, `/friends/api/v1/${two.accountId}/summary`, two.token);
    assert.deepEqual([own.status, own.body.friends], [200, []]);
    assert.equal((await post(port, friendsUrl(two.accountId, three.accountId), two.token)).status, 204);
    const kept = fs.readdirSync(path.dirname(file)).filter((name) => name.startsWith("friends.json.damaged-"));
    assert.deepEqual(kept.map((name) => fs.readFileSync(path.join(path.dirname(file), name), "utf8")), ["{\"friends\": {"]);
  } finally {
    backend.close();
  }
});

test("a deleted account leaves its friends' lists, one deleted before that was done too", async () => {
  let backend = await startBackend();
  try {
    const [one, two] = await players(backend.port);
    const three = await userLogin(backend.port, "FriendThree");
    for (const friend of [two, three]) {
      assert.equal((await post(backend.port, friendsUrl(one.accountId, friend.accountId), one.token)).status, 204);
      assert.equal((await post(backend.port, friendsUrl(friend.accountId, one.accountId), friend.token)).status, 204);
      for (const status of ["PENDING", "ACCEPTED"]) assert.equal((await notification(one.client, "Friend")).status, status);
    }
    const listed = async () => [(await get(backend.port, `${friendsUrl(one.accountId)}?includePending=true`, one.token)).body,
      (await get(backend.port, `/friends/api/v1/${one.accountId}/summary`, one.token)).body.friends].map((list) => list.map(({ accountId }) => accountId));
    assert.deepEqual(await listed(), [[two.accountId, three.accountId], [two.accountId, three.accountId]]);

    assert.equal((await post(backend.port, `/admin/api/accounts/${two.accountId}/delete`, undefined, { confirm: "FriendTwo" })).status, 200);
    assert.deepEqual(await listed(), [[three.accountId], [three.accountId]]);
    assert.deepEqual(await notification(one.client, "FriendRemoval"), { accountId: two.accountId, reason: "DELETED" });
    assert.equal((await one.client.next((stanza) => stanza.name === "presence" && stanza.attrs.type === "unavailable")).attrs.from, two.jid);
    const saved = () => Object.keys(JSON.parse(fs.readFileSync(path.join(backend.dataDir, "accounts", one.accountId, "friends.json"), "utf8")).friends);
    assert.deepEqual(saved(), [three.accountId]);
    one.client.close();
    two.client.close();

    // Deleted by an older version: still in the friend's file.
    backend = await backend.restart({ beforeStart: () => fs.rmSync(path.join(backend.dataDir, "accounts", three.accountId), { recursive: true }) });
    assert.deepEqual(saved(), [three.accountId]);
    assert.deepEqual(await listed(), [[], []]);
  } finally {
    backend.close();
  }
});
