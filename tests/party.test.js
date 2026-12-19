import { test } from "node:test";
import assert from "node:assert/strict";
import { get, post, request, startBackend, userLogin } from "./helpers.js";
import { login } from "./xmpp-client.js";

const base = "/party/api/v1/Fortnite";
const type = (name) => `com.epicgames.social.party.notification.v0.${name}`;

async function player(port, name) {
  const account = await userLogin(port, name);
  const xmpp = await login(port, account.accountId, account.token);
  return { ...account, ...xmpp };
}

async function notification(client, name, match = () => true) {
  const message = await client.next((stanza) => {
    if (stanza.name !== "message" || !stanza.attrs.from.startsWith("xmpp-admin@")) return false;
    const body = JSON.parse(stanza.child("body").text());
    return body.type === type(name) && match(body);
  });
  return JSON.parse(message.child("body").text());
}

// What 8.30's client sends when it logs in (FOnlinePartySystemMcpV2 CreateParty).
const createBody = (jid, name) => ({
  config: { join_confirmation: false, joinability: "OPEN", max_size: 16 },
  join_info: { connection: { id: jid, meta: { "urn:epic:conn:platform_s": "WIN", "urn:epic:conn:type_s": "game" } },
    meta: { "urn:epic:member:dn_s": name } },
  meta: { "urn:epic:cfg:party-type-id_s": "default", "urn:epic:cfg:build-id_s": "1:1:5793395" }
});

test("8.30's login party: the summary, the party it creates with every field the client requires, and its updates", async () => {
  const backend = await startBackend();
  try {
    const one = await player(backend.port, "PartyOne");
    const summary = await get(backend.port, `${base}/user/${one.accountId}`, one.token);
    assert.equal(summary.status, 200);
    assert.deepEqual(summary.body, { current: [], pending: [], invites: [], pings: [] });

    const created = await post(backend.port, `${base}/parties`, one.token, createBody(one.jid, "PartyOne"));
    assert.equal(created.status, 200);
    const party = created.body;
    for (const key of ["id", "revision", "config", "members", "invites", "applicants", "meta", "created_at"]) assert.ok(key in party, key);
    for (const key of ["invite_ttl", "join_confirmation", "joinability", "max_size"]) assert.ok(key in party.config, key);
    assert.equal(party.members.length, 1);
    const [member] = party.members;
    assert.equal(member.account_id, one.accountId);
    assert.equal(member.role, "CAPTAIN");
    assert.equal(member.connections[0].id, one.jid);
    assert.equal(member.meta["urn:epic:member:dn_s"], "PartyOne");
    assert.equal(party.meta["urn:epic:cfg:build-id_s"], "1:1:5793395");
    assert.deepEqual((await get(backend.port, `${base}/user/${one.accountId}`, one.token)).body.current.map((entry) => entry.id), [party.id]);

    const patched = await request(backend.port, "PATCH", `${base}/parties/${party.id}/members/${one.accountId}/meta`, one.token,
      { delete: [], update: { "Default:Outfit_j": "{}" }, revision: 0 });
    assert.equal(patched.status, 204);
    const state = await notification(one.client, "MEMBER_STATE_UPDATED");
    assert.equal(state.party_id, party.id);
    assert.deepEqual(state.member_state_updated, { "Default:Outfit_j": "{}" });

    assert.equal((await request(backend.port, "PATCH", `${base}/parties/${party.id}`, one.token,
      { config: { joinability: "OPEN" }, meta: { delete: [], update: { "Default:PrivacySettings_j": "{}" } }, revision: 1 })).status, 204);
    const updated = await notification(one.client, "PARTY_UPDATED");
    assert.equal(updated.captain_id, one.accountId);
    assert.deepEqual(updated.party_state_updated, { "Default:PrivacySettings_j": "{}" });
    one.client.close();
  } finally {
    backend.close();
  }
});

test("a second player joins, the captain leaves and the other becomes captain, and the last one out ends the party", async () => {
  const backend = await startBackend();
  try {
    const one = await player(backend.port, "PartyCaptain");
    const two = await player(backend.port, "PartyGuest");
    const party = (await post(backend.port, `${base}/parties`, one.token, createBody(one.jid, "PartyCaptain"))).body;
    await post(backend.port, `${base}/parties`, two.token, createBody(two.jid, "PartyGuest"));

    assert.equal((await post(backend.port, `${base}/parties/${party.id}/invites/${two.accountId}`, one.token, {})).status, 204);
    const invite = await notification(two.client, "INITIAL_INVITE");
    assert.deepEqual([invite.inviter_id, invite.invitee_id, invite.party_id], [one.accountId, two.accountId, party.id]);

    // 8.30 joins through the inviter: the URL names the party member, the token the joiner (#416).
    const joined = await post(backend.port, `${base}/parties/${party.id}/members/${one.accountId}/join`, two.token,
      { connection: { id: two.jid, meta: {} }, meta: { "urn:epic:member:dn_s": "PartyGuest" } });
    assert.deepEqual(joined.body, { status: "JOINED", party_id: party.id });
    assert.equal((await notification(one.client, "MEMBER_JOINED")).account_id, two.accountId);
    assert.equal((await get(backend.port, `${base}/parties/${party.id}`, two.token)).body.members.length, 2);

    assert.equal((await request(backend.port, "DELETE", `${base}/parties/${party.id}/members/${one.accountId}`, one.token)).status, 204);
    // (The guest's own login party ended as it joined: it heard its own MEMBER_LEFT there first.)
    assert.equal((await notification(two.client, "MEMBER_LEFT", (body) => body.party_id === party.id)).account_id, one.accountId);
    assert.equal((await notification(two.client, "MEMBER_NEW_CAPTAIN")).account_id, two.accountId);
    assert.equal((await request(backend.port, "DELETE", `${base}/parties/${party.id}/members/${two.accountId}`, two.token)).status, 204);
    assert.equal((await get(backend.port, `${base}/parties/${party.id}`, two.token)).status, 404);
    one.client.close();
    two.client.close();
  } finally {
    backend.close();
  }
});

test("9.10's pings: a ping reaches the one pinged and the summary, who joins the pinger's invite-only party from it", async () => {
  const backend = await startBackend();
  try {
    const one = await player(backend.port, "PingCaptain");
    const two = await player(backend.port, "PingGuest");
    const body = createBody(one.jid, "PingCaptain");
    const party = (await post(backend.port, `${base}/parties`, one.token, { ...body, config: { ...body.config, joinability: "INVITE_ONLY" } })).body;
    await post(backend.port, `${base}/parties`, two.token, createBody(two.jid, "PingGuest"));

    // CreatePing: .../user/{the one pinged}/pings/{the pinger}, by the pinger.
    const pinged = await post(backend.port, `${base}/user/${two.accountId}/pings/${one.accountId}`, one.token, {});
    assert.equal(pinged.status, 200);
    assert.deepEqual([pinged.body.sent_by, pinged.body.sent_to], [one.accountId, two.accountId]);
    const ping = await notification(two.client, "PING");
    assert.deepEqual([ping.pinger_id, ping.pinger_dn, ping.ns], [one.accountId, "PingCaptain", "Fortnite"]);
    assert.ok(Date.parse(ping.expires) > Date.now());
    assert.deepEqual((await get(backend.port, `${base}/user/${two.accountId}`, two.token)).body.pings.map(({ sent_by }) => sent_by), [one.accountId]);
    assert.equal((await post(backend.port, `${base}/user/${two.accountId}/pings/${one.accountId}`, (await userLogin(backend.port, "PingOther")).token, {})).status, 403);

    // GetPingerParties (9.40): only the one pinged, with a live ping, gets the pinger's parties, as GET .../parties/{id} has them.
    const pingerParties = await get(backend.port, `${base}/user/${two.accountId}/pings/${one.accountId}/parties`, two.token);
    assert.equal(pingerParties.status, 200);
    assert.deepEqual(pingerParties.body, [(await get(backend.port, `${base}/parties/${party.id}`, one.token)).body]);
    assert.equal((await get(backend.port, `${base}/user/${two.accountId}/pings/${one.accountId}/parties`, one.token)).status, 403);
    const unpinged = await get(backend.port, `${base}/user/${one.accountId}/pings/${two.accountId}/parties`, one.token);
    assert.equal(unpinged.status, 404);
    assert.equal(unpinged.body.errorCode, "errors.com.epicgames.social.party.ping_not_found");

    // JoinPartyFromPing: the one pinged joins the pinger's party, though it is invite only, and the ping is gone.
    const joined = await post(backend.port, `${base}/user/${two.accountId}/pings/${one.accountId}/join`, two.token,
      { connection: { id: two.jid, meta: {} }, meta: { "urn:epic:member:dn_s": "PingGuest" } });
    assert.equal(joined.status, 200);
    assert.deepEqual(joined.body, { status: "JOINED", party_id: party.id });
    assert.deepEqual((await get(backend.port, `${base}/parties/${party.id}`, one.token)).body.members.map(({ account_id }) => account_id),
      [one.accountId, two.accountId]);
    assert.deepEqual((await get(backend.port, `${base}/user/${two.accountId}`, two.token)).body.pings, []);
    assert.equal((await get(backend.port, `${base}/user/${two.accountId}/pings/${one.accountId}/parties`, two.token)).status, 404);

    // DeletePing: taken back, it leaves the summary.
    await post(backend.port, `${base}/user/${two.accountId}/pings/${one.accountId}`, one.token, {});
    assert.equal((await request(backend.port, "DELETE", `${base}/user/${two.accountId}/pings/${one.accountId}`, one.token)).status, 204);
    assert.deepEqual((await get(backend.port, `${base}/user/${two.accountId}`, two.token)).body.pings, []);
    one.client.close();
    two.client.close();
  } finally {
    backend.close();
  }
});

test("the undelivered count is the user's waiting pings and invites, and drops as they are dismissed", async () => {
  const backend = await startBackend();
  try {
    const one = await player(backend.port, "CountCaptain");
    const two = await player(backend.port, "CountGuest");
    const count = async () => (await get(backend.port, `${base}/user/${two.accountId}/notifications/undelivered/count`, two.token)).body;
    assert.deepEqual(await count(), { invites: 0, pings: 0 });
    const party = (await post(backend.port, `${base}/parties`, one.token, createBody(one.jid, "CountCaptain"))).body;
    assert.equal((await post(backend.port, `${base}/user/${two.accountId}/pings/${one.accountId}`, one.token, {})).status, 200);
    assert.equal((await post(backend.port, `${base}/parties/${party.id}/invites/${two.accountId}`, one.token, {})).status, 204);
    assert.deepEqual(await count(), { invites: 1, pings: 1 });
    assert.equal((await request(backend.port, "DELETE", `${base}/user/${two.accountId}/pings/${one.accountId}`, two.token)).status, 204);
    assert.deepEqual(await count(), { invites: 1, pings: 0 });
    // 11.11's combined invite and ping (bSendCombinedInvitesAndPings): one request for both.
    assert.equal((await post(backend.port, `${base}/parties/${party.id}/invites/${two.accountId}?sendPing=true`, one.token, {})).status, 204);
    assert.deepEqual(await count(), { invites: 1, pings: 1 });
  } finally {
    await backend.close();
  }
});

// 12.30's DeclineSingleInvite (Core-Backend #564): .../invites/<accountId>/<fromAccountId>/decline drops only that sender's invite.
test("12.30's single invite decline drops the invite from that sender only", async () => {
  const backend = await startBackend();
  try {
    const one = await player(backend.port, "DeclineCaptainA");
    const three = await player(backend.port, "DeclineCaptainB");
    const two = await player(backend.port, "DeclineGuest");
    const first = (await post(backend.port, `${base}/parties`, one.token, createBody(one.jid, "DeclineCaptainA"))).body;
    const second = (await post(backend.port, `${base}/parties`, three.token, createBody(three.jid, "DeclineCaptainB"))).body;
    assert.equal((await post(backend.port, `${base}/parties/${first.id}/invites/${two.accountId}`, one.token, {})).status, 204);
    assert.equal((await post(backend.port, `${base}/parties/${second.id}/invites/${two.accountId}`, three.token, {})).status, 204);
    const invites = async () => (await get(backend.port, `${base}/user/${two.accountId}`, two.token)).body.invites.map(({ sent_by }) => sent_by);
    assert.deepEqual(await invites(), [one.accountId, three.accountId]);
    // Another sender's id declines nothing; only the invitee may decline.
    assert.equal((await post(backend.port, `${base}/parties/${first.id}/invites/${two.accountId}/${three.accountId}/decline`, two.token, {})).status, 204);
    assert.deepEqual(await invites(), [one.accountId, three.accountId]);
    assert.equal((await post(backend.port, `${base}/parties/${first.id}/invites/${two.accountId}/${one.accountId}/decline`, one.token, {})).status, 403);
    assert.equal((await post(backend.port, `${base}/parties/${first.id}/invites/${two.accountId}/${one.accountId}/decline`, two.token, {})).status, 204);
    assert.deepEqual(await invites(), [three.accountId]);
  } finally {
    await backend.close();
  }
});

// A party of two where the guest joined with the given connection fields (12.00's FConnectionInfo has offline_ttl).
async function partyOfTwo(port, names, connection = {}) {
  const one = await player(port, names[0]);
  const two = await player(port, names[1]);
  const party = (await post(port, `${base}/parties`, one.token, createBody(one.jid, names[0]))).body;
  await post(port, `${base}/parties`, two.token, createBody(two.jid, names[1]));
  await post(port, `${base}/parties/${party.id}/invites/${two.accountId}`, one.token, {});
  const joined = await post(port, `${base}/parties/${party.id}/members/${one.accountId}/join`, two.token,
    { connection: { id: two.jid, meta: {}, ...connection }, meta: { "urn:epic:member:dn_s": names[1] } });
  assert.deepEqual(joined.body, { status: "JOINED", party_id: party.id });
  await notification(one.client, "MEMBER_JOINED");
  return { one, two, party };
}

test("a member whose XMPP connection closes is disconnected, and expired after its connection's offline_ttl", async () => {
  const backend = await startBackend();
  try {
    const { one, two, party } = await partyOfTwo(backend.port, ["ExpiryCaptain", "ExpiryGuest"], { offline_ttl: 1 });
    assert.equal((await get(backend.port, `${base}/parties/${party.id}`, one.token)).body.members[1].connections[0].offline_ttl, 1);
    two.client.close();
    const disconnected = await notification(one.client, "MEMBER_DISCONNECTED");
    assert.equal(disconnected.account_id, two.accountId);
    assert.ok(disconnected.connection.disconnected_at);
    assert.equal((await notification(one.client, "MEMBER_EXPIRED")).account_id, two.accountId);
    assert.deepEqual((await get(backend.port, `${base}/parties/${party.id}`, one.token)).body.members.map((member) => member.account_id), [one.accountId]);
    one.client.close();
  } finally {
    backend.close();
  }
});

test("a member back on XMPP before its offline_ttl is connected again and stays", async () => {
  const backend = await startBackend();
  try {
    const { one, two, party } = await partyOfTwo(backend.port, ["ReturnCaptain", "ReturnGuest"], { offline_ttl: 1 });
    two.client.close();
    await notification(one.client, "MEMBER_DISCONNECTED");
    const again = await login(backend.port, two.accountId, two.token);
    const connected = await notification(one.client, "MEMBER_CONNECTED");
    assert.equal(connected.account_id, two.accountId);
    assert.equal(connected.connection.disconnected_at, undefined);
    await new Promise((resolve) => setTimeout(resolve, 1500));
    assert.equal((await get(backend.port, `${base}/parties/${party.id}`, one.token)).body.members.length, 2);
    one.client.close();
    again.client.close();
  } finally {
    backend.close();
  }
});

test("a connection without an offline_ttl (builds that send none) keeps its member when its XMPP connection closes", async () => {
  const backend = await startBackend();
  try {
    const { one, two, party } = await partyOfTwo(backend.port, ["KeepCaptain", "KeepGuest"]);
    two.client.close();
    await new Promise((resolve) => setTimeout(resolve, 500));
    const members = (await get(backend.port, `${base}/parties/${party.id}`, one.token)).body.members;
    assert.equal(members.length, 2);
    assert.equal(members[1].connections[0].disconnected_at, undefined);
    one.client.close();
  } finally {
    backend.close();
  }
});

// Core-Backend #575: a restarted game rejoins on a new XMPP address while its old connection (no offline_ttl) still looks
// connected; the member takes the new connection, or the game says voice chat is active on another device.
test("a member rejoining on a new connection takes it, and the party hears MEMBER_CONNECTED", async () => {
  const backend = await startBackend();
  try {
    const { one, two, party } = await partyOfTwo(backend.port, ["NewConnCaptain", "NewConnGuest"]);
    const same = await post(backend.port, `${base}/parties/${party.id}/members/${two.accountId}/join`, two.token,
      { connection: { id: two.jid, meta: {} }, meta: {} });
    assert.deepEqual(same.body, { status: "JOINED", party_id: party.id });
    const newJid = `${two.jid}-restarted`;
    const back = await post(backend.port, `${base}/parties/${party.id}/members/${two.accountId}/join`, two.token,
      { connection: { id: newJid, meta: {} }, meta: {} });
    assert.deepEqual(back.body, { status: "JOINED", party_id: party.id });
    const connected = await notification(one.client, "MEMBER_CONNECTED");
    assert.equal(connected.account_id, two.accountId);
    const members = (await get(backend.port, `${base}/parties/${party.id}`, one.token)).body.members;
    assert.equal(members.length, 2);
    assert.deepEqual(members[1].connections.map((connection) => connection.id), [newJid]);
    for (const client of [one.client, two.client]) client.close();
  } finally {
    backend.close();
  }
});

test("INVITE_AND_FORMER lets in the invited and former members only", async () => {
  const backend = await startBackend();
  try {
    const { one, two, party } = await partyOfTwo(backend.port, ["FormerCaptain", "FormerGuest"]);
    const three = await player(backend.port, "FormerStranger");
    assert.equal((await request(backend.port, "PATCH", `${base}/parties/${party.id}`, one.token,
      { config: { joinability: "INVITE_AND_FORMER" }, meta: { delete: [], update: {} }, revision: 2 })).status, 204);
    const refused = await post(backend.port, `${base}/parties/${party.id}/members/${three.accountId}/join`, three.token,
      { connection: { id: three.jid, meta: {} }, meta: {} });
    assert.equal(refused.status, 403);
    assert.equal(refused.body.errorCode, "errors.com.epicgames.social.party.party_join_forbidden");
    assert.equal((await request(backend.port, "DELETE", `${base}/parties/${party.id}/members/${two.accountId}`, two.token)).status, 204);
    const back = await post(backend.port, `${base}/parties/${party.id}/members/${two.accountId}/join`, two.token,
      { connection: { id: two.jid, meta: {} }, meta: {} });
    assert.deepEqual(back.body, { status: "JOINED", party_id: party.id });
    for (const client of [one.client, two.client, three.client]) client.close();
  } finally {
    backend.close();
  }
});

// A backend restart keeps the parties: the client rejoins its own party on its new XMPP connection (12.00), which used to
// answer party_not_found and split the party.
test("a party survives a backend restart: its members rejoin it, and a member gone for good still expires", async () => {
  let backend = await startBackend();
  try {
    const { one, two, party } = await partyOfTwo(backend.port, ["RestartCaptain", "RestartGuest"], { offline_ttl: 2 });
    const kept = await player(backend.port, "RestartKeeper");
    const keptParty = (await post(backend.port, `${base}/parties`, kept.token, createBody(kept.jid, "RestartKeeper"))).body;

    backend = await backend.restart();

    const again = await login(backend.port, one.accountId, one.token);
    const rejoined = await post(backend.port, `${base}/parties/${party.id}/members/${one.accountId}/join`, one.token,
      { connection: { id: again.jid, meta: {}, offline_ttl: 2 }, meta: { "urn:epic:member:dn_s": "RestartCaptain" } });
    assert.deepEqual(rejoined.body, { status: "JOINED", party_id: party.id });
    const restored = (await get(backend.port, `${base}/parties/${party.id}`, one.token)).body;
    assert.equal(restored.members.find((member) => member.role === "CAPTAIN").account_id, one.accountId);
    assert.equal(restored.meta["urn:epic:cfg:build-id_s"], "1:1:5793395");
    // The guest never came back: out after its offline_ttl, as if its XMPP had closed on a running backend.
    assert.equal((await notification(again.client, "MEMBER_EXPIRED")).account_id, two.accountId);
    assert.deepEqual((await get(backend.port, `${base}/parties/${party.id}`, one.token)).body.members.map((member) => member.account_id), [one.accountId]);

    // A member without an offline_ttl (builds that send none) is kept, and leaving works.
    assert.equal((await get(backend.port, `${base}/parties/${keptParty.id}`, kept.token)).body.members.length, 1);
    assert.equal((await request(backend.port, "DELETE", `${base}/parties/${keptParty.id}/members/${kept.accountId}`, kept.token)).status, 204);
    again.client.close();
  } finally {
    backend.close();
  }
});
