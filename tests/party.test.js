import { test } from "node:test";
import assert from "node:assert/strict";
import { createPartyStore, describeUpdate, partyRoutes } from "../src/services/party/parties.js";
import { once } from "node:events";
import express from "express";
import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import { dedicatedServerToken, get, post, request, send, startBackend, userLogin } from "./helpers.js";
import { login } from "./xmpp-client.js";
import { recentLogs } from "../src/log.js";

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

test("16.30's Request to Join: the one asked hears of it, a second one renews it, and its time runs out", async () => {
  const backend = await startBackend();
  try {
    const one = await player(backend.port, "IntentLeader");
    const two = await player(backend.port, "IntentGuest");
    const ask = (to, from, token, version = "16.30-CL-16163563") => send({ host: "127.0.0.1", port: backend.port, method: "POST", path: `${base}/members/${to}/intentions/${from}`,
      headers: { "User-Agent": `Fortnite/++Fortnite+Release-${version} Windows/10.0.19041.1.256.64bit`, Authorization: `bearer ${token}`, "Content-Type": "application/json" } }, "{}");
    assert.equal((await ask(one.accountId, two.accountId, two.token)).status, 404, "no party to ask for");
    const body = createBody(one.jid, "IntentLeader");
    body.config = { ...body.config, joinability: "INVITE_ONLY", intention_ttl: 1 };
    const party = (await post(backend.port, `${base}/parties`, one.token, body)).body;
    const other = await userLogin(backend.port, "IntentOther");
    assert.equal((await ask(one.accountId, two.accountId, other.token)).status, 403, "nobody asks for another");
    const older = await ask(one.accountId, two.accountId, two.token, "16.20-CL-15987165");
    assert.equal(older.status, 404);
    assert.equal(older.body.errorCode, (await post(backend.port, `${base}/members/nothing/here`, two.token, {})).body.errorCode, "16.20 has no such route");
    const asked = await ask(one.accountId, two.accountId, two.token);
    assert.equal(asked.status, 200);
    assert.deepEqual([asked.body.requester_id, asked.body.requester_dn, asked.body.requestee_id], [two.accountId, "IntentGuest", one.accountId]);
    const heard = await notification(one.client, "INITIAL_INTENTION");
    assert.deepEqual([heard.requester_id, heard.requester_dn, heard.party_id, heard.ns], [two.accountId, "IntentGuest", party.id, "Fortnite"]);
    const again = await ask(one.accountId, two.accountId, two.token);
    assert.ok(Date.parse(again.body.expires_at) >= Date.parse(asked.body.expires_at));
    assert.equal((await notification(one.client, "INTENTION_EXPIRED")).sent_at, again.body.sent_at, "the renewed one's end, once");
    // Asking lets nobody in by itself: the leader's invite does.
    const join = () => post(backend.port, `${base}/parties/${party.id}/members/${two.accountId}/join`, two.token, { connection: { id: two.jid, meta: {} }, meta: {} });
    assert.equal((await join()).status, 403);
    assert.equal((await post(backend.port, `${base}/parties/${party.id}/invites/${two.accountId}`, one.token, {})).status, 204);
    assert.equal((await join()).status, 200);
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

test("the inviter hears of a declined invite, from 9.41 on (15.10's OnPartyInviteDeclined)", async () => {
  const backend = await startBackend();
  try {
    const one = await player(backend.port, "ToldCaptain");
    const two = await player(backend.port, "ToldGuest");
    const party = (await post(backend.port, `${base}/parties`, one.token, createBody(one.jid, "ToldCaptain"))).body;
    const invite = () => post(backend.port, `${base}/parties/${party.id}/invites/${two.accountId}`, one.token, {});
    const decline = (agent, from = "") => send({ host: "127.0.0.1", port: backend.port, method: "POST", path: `${base}/parties/${party.id}/invites/${two.accountId}${from}/decline`,
      headers: { "User-Agent": agent, Authorization: `bearer ${two.token}`, "Content-Type": "application/json" } }, "{}");
    // 8.51's client doesn't know the message: the first one that comes is 15.10's.
    await invite();
    assert.equal((await decline("Fortnite/++Fortnite+Release-8.51-CL-6165369 Windows/10.0.19041.1.256.64bit")).status, 204);
    for (const from of ["", `/${one.accountId}`]) {
      await invite();
      const sent = await notification(two.client, "INITIAL_INVITE");
      assert.equal((await decline("Fortnite/++Fortnite+Release-15.10-CL-15014719 Windows/10.0.19041.1.256.64bit", from)).status, 204);
      const told = await notification(one.client, "INVITE_DECLINED");
      assert.deepEqual([told.party_id, told.inviter_id, told.invitee_id], [party.id, one.accountId, two.accountId]);
      assert.ok(sent.sent_at <= told.sent_at);
    }
    one.client.close();
    two.client.close();
  } finally {
    await backend.close();
  }
});

test("an invite is taken back when its sender leaves or the party is gone, and the one invited hears it, from 9.41 on", async () => {
  const backend = await startBackend();
  try {
    const [one, two, guest] = [await player(backend.port, "LeavesFirst"), await player(backend.port, "StaysOn"), await player(backend.port, "InvitedGuest")];
    const as = (agent, who, method, path) => send({ host: "127.0.0.1", port: backend.port, method, path: `${base}/${path}`,
      headers: { "User-Agent": `Fortnite/++Fortnite+Release-${agent} Windows/10.0.19041.1.256.64bit`, Authorization: `bearer ${who.token}`, ...(method === "POST" ? { "Content-Type": "application/json" } : {}) } }, method === "POST" ? "{}" : undefined);
    const waiting = async () => (await get(backend.port, `${base}/user/${guest.accountId}`, guest.token)).body.invites.map((invite) => invite.sent_by);
    const newParty = async () => (await post(backend.port, `${base}/parties`, one.token, createBody(one.jid, "LeavesFirst"))).body;
    // 8.51 doesn't know the message: the first one that comes is 15.10's.
    let party = await newParty();
    await as("8.51-CL-6165369", one, "POST", `parties/${party.id}/invites/${guest.accountId}`);
    assert.equal((await as("8.51-CL-6165369", one, "DELETE", `parties/${party.id}/members/${one.accountId}`)).status, 204);
    assert.deepEqual(await waiting(), []);

    // The sender leaves a party that goes on: their invite goes, the other member's stays.
    party = await newParty();
    await post(backend.port, `${base}/parties/${party.id}/members/${two.accountId}/join`, two.token, { connection: { id: two.jid, meta: {} }, meta: {} });
    const other = await player(backend.port, "OtherGuest");
    await as("15.10-CL-15014719", one, "POST", `parties/${party.id}/invites/${guest.accountId}`);
    await as("15.10-CL-15014719", two, "POST", `parties/${party.id}/invites/${other.accountId}`);
    await as("15.10-CL-15014719", one, "DELETE", `parties/${party.id}/members/${one.accountId}`);
    let told = await notification(guest.client, "INVITE_CANCELLED");
    assert.deepEqual([told.party_id, told.inviter_id, told.invitee_id], [party.id, one.accountId, guest.accountId]);
    assert.deepEqual(await waiting(), []);

    // The party is gone with its last member.
    await as("15.10-CL-15014719", two, "DELETE", `parties/${party.id}/members/${two.accountId}`);
    told = await notification(other.client, "INVITE_CANCELLED");
    assert.deepEqual([told.party_id, told.inviter_id, told.invitee_id], [party.id, two.accountId, other.accountId]);
    for (const who of [one, two, guest, other]) who.client.close();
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

test("an offline_ttl longer than a timer counts doesn't take the member out at once", async () => {
  const backend = await startBackend();
  try {
    const { one, two, party } = await partyOfTwo(backend.port, ["LongCaptain", "LongGuest"], { offline_ttl: 3_000_000 });
    assert.equal((await post(backend.port, `${base}/parties/${party.id}/members/${two.accountId}/disconnect`, two.token, { id: two.jid })).status, 204);
    await notification(one.client, "MEMBER_DISCONNECTED");
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.equal((await get(backend.port, `${base}/parties/${party.id}`, one.token)).body.members.length, 2);
    one.client.close();
    two.client.close();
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

// Core-Backend #580: a member who isn't there never sends the member state 13.20's captain waits for at Play, so a party
// doesn't keep one. A crash or a restart has a grace to come back in.
const membersOf = async (port, party, { token }) => (await get(port, `${base}/parties/${party.id}`, token)).body.members?.map((member) => member.account_id);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test("a member who never comes back is taken out after the grace, with an offline_ttl of 1800 or with none (#580)", async () => {
  const backend = await startBackend({ partyAbsenceGraceMs: 800 });
  try {
    for (const [names, connection, gone] of [[["LongTtlCaptain", "LongTtlGuest"], { offline_ttl: 1800 }, "MEMBER_EXPIRED"], [["NoTtlCaptain", "NoTtlGuest"], {}, "MEMBER_LEFT"]]) {
      const { one, two, party } = await partyOfTwo(backend.port, names, connection);
      two.client.close();
      await wait(300);
      assert.deepEqual(await membersOf(backend.port, party, one), [one.accountId, two.accountId]);
      assert.equal((await notification(one.client, gone)).account_id, two.accountId);
      assert.deepEqual(await membersOf(backend.port, party, one), [one.accountId]);
      one.client.close();
    }
  } finally {
    backend.close();
  }
});

test("a crashed member back within the grace stays, on a build that sends no offline_ttl too (#580)", async () => {
  const backend = await startBackend({ partyAbsenceGraceMs: 800 });
  try {
    const { one, two, party } = await partyOfTwo(backend.port, ["CrashCaptain", "CrashGuest"]);
    two.client.close();
    await wait(300);
    const again = await login(backend.port, two.accountId, two.token, "V2:Fortnite:WIN::again");
    await wait(1000);
    assert.deepEqual(await membersOf(backend.port, party, one), [one.accountId, two.accountId]);
    again.client.close();
    one.client.close();
  } finally {
    backend.close();
  }
});

test("a gone captain is taken out and the next captain is a member who is there (#580)", async () => {
  const backend = await startBackend({ partyAbsenceGraceMs: 800 });
  try {
    const { one, two, party } = await partyOfTwo(backend.port, ["GoneCaptain", "GoneGuest"], { offline_ttl: 1800 });
    const three = await player(backend.port, "GoneThird");
    await post(backend.port, `${base}/parties/${party.id}/members/${three.accountId}/join`, three.token, { connection: { id: three.jid, meta: {}, offline_ttl: 1800 }, meta: {} });
    one.client.close();
    await wait(300);
    two.client.close();
    assert.equal((await notification(three.client, "MEMBER_NEW_CAPTAIN")).account_id, three.accountId);
    assert.equal((await notification(three.client, "MEMBER_EXPIRED", (body) => body.account_id === two.accountId)).account_id, two.accountId);
    assert.deepEqual(await membersOf(backend.port, party, three), [three.accountId]);
    three.client.close();
  } finally {
    backend.close();
  }
});

test("both members are kept over a restart once they are back; one who isn't is taken out soon, and may still rejoin (#580)", async () => {
  let backend = await startBackend();
  try {
    const { one, two, party } = await partyOfTwo(backend.port, ["GhostCaptain", "GhostGuest"], { offline_ttl: 1800 });
    const old = await player(backend.port, "GhostOldBuild");
    await post(backend.port, `${base}/parties/${party.id}/members/${old.accountId}/join`, old.token, { connection: { id: old.jid, meta: {} }, meta: {} });
    assert.equal((await request(backend.port, "PATCH", `${base}/parties/${party.id}`, one.token, { config: { joinability: "INVITE_ONLY" } })).status, 204);

    backend = await backend.restart({ partyRestoreGraceMs: 1500 });
    const again = await login(backend.port, one.accountId, one.token);
    const guest = await login(backend.port, two.accountId, two.token);
    assert.equal((await notification(again.client, "MEMBER_LEFT")).account_id, old.accountId);
    await wait(300);
    assert.deepEqual(await membersOf(backend.port, party, one), [one.accountId, two.accountId]);

    const late = await post(backend.port, `${base}/parties/${party.id}/members/${old.accountId}/join`, old.token, { connection: { id: old.jid, meta: {} }, meta: {} });
    assert.deepEqual(late.body, { status: "JOINED", party_id: party.id });

    // A kick after that stands: the restart gives nobody a way back in.
    const join = [`${base}/parties/${party.id}/members/${two.accountId}/join`, two.token, { connection: { id: guest.jid, meta: {} }, meta: {} }];
    assert.equal((await request(backend.port, "DELETE", `${base}/parties/${party.id}/members/${two.accountId}`, one.token)).status, 204);
    assert.equal((await post(backend.port, ...join)).status, 403);
    again.client.close();
    guest.client.close();
  } finally {
    backend.close();
  }
});

test("a player back after hours finds no party with members long gone, whether the backend ran on or not (#580)", async () => {
  let backend = await startBackend();
  try {
    const { one, party } = await partyOfTwo(backend.port, ["HoursCaptain", "HoursGuest"]);
    const other = await player(backend.port, "HoursOther");
    const second = (await post(backend.port, `${base}/parties`, other.token, createBody(other.jid, "HoursOther"))).body;
    const current = async ({ accountId, token }) => (await get(backend.port, `${base}/user/${accountId}`, token)).body.current;
    const file = path.join(backend.dataDir, "party", "parties.json");
    // As the file is when the first party's members left hours before the backend stopped, and the second's was in the game.
    backend = await backend.restart({ beforeStart() {
      const saved = JSON.parse(fs.readFileSync(file, "utf8"));
      assert.ok(Date.now() - saved.alive_at < 60_000);
      for (const entry of saved.parties) {
        entry.absences = entry.id === party.id ? Object.fromEntries(entry.members.map((member) => [member.account_id, Date.now() - 3 * 3600_000])) : {};
      }
      fs.writeFileSync(file, JSON.stringify(saved));
    } });
    assert.deepEqual(await current(one), []);
    assert.deepEqual((await current(other)).map(({ id }) => id), [second.id]);

    // The backend itself was off for hours: nobody is still in that party.
    backend = await backend.restart({ beforeStart() {
      const saved = JSON.parse(fs.readFileSync(file, "utf8"));
      assert.equal(saved.parties.length, 1);
      saved.alive_at -= 3 * 3600_000;
      saved.parties[0].absences = {};
      fs.writeFileSync(file, JSON.stringify(saved));
    } });
    assert.deepEqual(await current(other), []);

    // The same from the file a backend before alive_at kept: its own time says when that was.
    assert.equal((await post(backend.port, `${base}/parties`, other.token, createBody(other.jid, "HoursOther"))).status, 200);
    backend = await backend.restart({ beforeStart() {
      const { alive_at: _, ...saved } = JSON.parse(fs.readFileSync(file, "utf8"));
      assert.equal(saved.parties.length, 1);
      for (const entry of saved.parties) delete entry.absences;
      fs.writeFileSync(file, JSON.stringify(saved));
      const then = new Date(Date.now() - 3 * 3600_000);
      fs.utimesSync(file, then, then);
    } });
    assert.deepEqual(await current(other), []);
  } finally {
    backend.close();
  }
});

test("a member whose XMPP is gone but whose game still runs stays: its own requests or its gameserver's say so (#580)", async () => {
  let backend = await startBackend({ partyAbsenceGraceMs: 4000 });
  try {
    const { one, two, party } = await partyOfTwo(backend.port, ["SeenCaptain", "SeenGuest"], { offline_ttl: 1800 });
    const server = await dedicatedServerToken(backend.port);
    const both = [one.accountId, two.accountId];
    const during = async (ms, sign) => {
      for (const end = Date.now() + ms; Date.now() < end; await wait(200)) assert.equal((await sign()).status, 200);
    };
    two.client.close();
    // A profile command of its match's server, then the token check every game makes.
    await during(5000, () => post(backend.port, `/fortnite/api/game/v2/profile/${two.accountId}/dedicated_server/QueryProfile?profileId=profile0&rvn=-1`, server, {}));
    assert.deepEqual(await membersOf(backend.port, party, one), both);
    await during(5000, () => get(backend.port, "/account/api/oauth/verify", two.token));
    assert.deepEqual(await membersOf(backend.port, party, one), both);

    // After a restart too: still in its game, its XMPP gone for longer than the grace before it and slow to come back.
    one.client.close();
    backend = await backend.restart({ partyRestoreGraceMs: 3500 });
    for (const { token } of [one, two]) assert.equal((await get(backend.port, "/account/api/oauth/verify", token)).status, 200);
    const again = await login(backend.port, one.accountId, one.token);
    await during(5000, () => get(backend.port, "/account/api/oauth/verify", two.token));
    assert.deepEqual(await membersOf(backend.port, party, one), both);

    // The game closed: nothing more is heard of it.
    assert.equal((await notification(again.client, "MEMBER_EXPIRED")).account_id, two.accountId);
    assert.deepEqual(await membersOf(backend.port, party, one), [one.accountId]);
    again.client.close();
  } finally {
    backend.close();
  }
});

test("an invite is over once its time is up: not listed, not counted and no way into an invite-only party", async () => {
  const backend = await startBackend();
  try {
    const host = await player(backend.port, "InviteHost");
    const guest = await player(backend.port, "InviteGuest");
    const party = (await post(backend.port, `${base}/parties`, host.token, createBody(host.jid, "InviteHost"))).body;
    assert.equal((await request(backend.port, "PATCH", `${base}/parties/${party.id}`, host.token, { config: { joinability: "INVITE_ONLY", invite_ttl: 1 } })).status, 204);
    const invite = () => post(backend.port, `${base}/parties/${party.id}/invites/${guest.accountId}`, host.token, {});
    const listed = async () => (await get(backend.port, `${base}/user/${guest.accountId}`, guest.token)).body.invites.length;
    const counted = async () => (await get(backend.port, `${base}/user/${guest.accountId}/notifications/undelivered/count`, guest.token)).body.invites;
    const join = () => post(backend.port, `${base}/parties/${party.id}/members/${guest.accountId}/join`, guest.token, { connection: { id: guest.jid, meta: {} }, meta: {} });

    assert.equal((await invite()).status, 204);
    assert.deepEqual([await listed(), await counted()], [1, 1]);
    await wait(1100);
    assert.deepEqual([await listed(), await counted()], [0, 0]);
    assert.equal((await join()).status, 403);
    assert.equal((await invite()).status, 204);
    assert.equal((await join()).body.status, "JOINED");
    host.client.close();
    guest.client.close();
  } finally {
    backend.close();
  }
});

test("INVITE_AND_FORMER doesn't let a kicked member back in without an invite", async () => {
  const backend = await startBackend();
  try {
    const { one, two, party } = await partyOfTwo(backend.port, ["KickCaptain", "KickGuest"]);
    await request(backend.port, "PATCH", `${base}/parties/${party.id}`, one.token, { config: { joinability: "INVITE_AND_FORMER" } });
    const join = () => post(backend.port, `${base}/parties/${party.id}/members/${two.accountId}/join`, two.token, { connection: { id: two.jid, meta: {} }, meta: {} });
    assert.equal((await request(backend.port, "DELETE", `${base}/parties/${party.id}/members/${two.accountId}`, one.token)).status, 204);
    assert.equal((await join()).status, 403);
    assert.equal((await post(backend.port, `${base}/parties/${party.id}/invites/${two.accountId}`, one.token, {})).status, 204);
    assert.equal((await join()).body.status, "JOINED");
    for (const client of [one.client, two.client]) client.close();
  } finally {
    backend.close();
  }
});

// The routes alone, with accounts "p0" to "p999" whose token is their id.
async function partyServer(parties) {
  const known = (id) => (/^p\d{1,3}$/.test(id) ? { id, displayName: id } : null);
  const app = express();
  app.use(express.json());
  app.use(partyRoutes({ parties, accounts: { get: known }, tokens: { find: (token) => (known(token) ? { accountId: token } : null) } }));
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  return { port: server.address().port, close: () => server.close() };
}

test("invites and pings: to accounts there are, an evening's worth of them, and an invite lasts a day at most", async () => {
  const server = await partyServer(createPartyStore());
  try {
    const party = (await post(server.port, `${base}/parties`, "p0", { config: { invite_ttl: 1e300 } })).body;
    assert.equal(party.config.invite_ttl, 86400);
    const invite = (to, from = "p0") => post(server.port, `${base}/parties/${party.id}/invites/${to}`, from, {});
    const ping = (to) => post(server.port, `${base}/user/${to}/pings/p0`, "p0", {});
    assert.equal((await invite("nobody")).status, 404);
    assert.equal((await ping("nobody")).status, 404);
    for (let i = 1; i <= 200; i++) assert.equal((await invite(`p${i}`)).status, 204);
    assert.equal((await invite("p201")).status, 429);
    assert.equal((await invite("p200")).status, 204, "one already invited can be invited again");
    for (let i = 1; i <= 200; i++) assert.equal((await ping(`p${i}`)).status, 200);
    assert.equal((await ping("p201")).status, 429);
    assert.equal((await ping("p200")).status, 200);
    assert.equal((await request(server.port, "DELETE", `${base}/user/p1/pings/p0`, "p1")).status, 204);
    assert.equal((await ping("p201")).status, 200);
  } finally {
    server.close();
  }
});

test("the kept parties have no invite or ping whose time is up", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-party-"));
  try {
    const parties = createPartyStore(dir);
    const at = (ms) => new Date(Date.now() + ms).toISOString();
    for (const [to, ms] of [["p1", -1000], ["p2", 60_000]]) parties.pings.set(to, [{ sent_by: "p0", sent_to: to, expires_at: at(ms) }]);
    parties.parties.set("party", { id: "party", ns: "Fortnite", members: [], formerMembers: new Set(), absences: new Map(),
      invites: [{ sent_to: "p1", expires_at: at(-1000) }, { sent_to: "p2", expires_at: at(60_000) }] });
    parties.changed();
    parties.flush();
    const kept = JSON.parse(fs.readFileSync(path.join(dir, "party", "parties.json"), "utf8"));
    assert.deepEqual(kept.pings.map((ping) => ping.sent_to), ["p2"]);
    assert.deepEqual(kept.parties[0].invites.map((invite) => invite.sent_to), ["p2"]);
    assert.deepEqual([...parties.pings.keys()], ["p2"]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test("CoreV2 #1247: a party update's log line has field names, states, playlists and numbers, and nothing private", () => {
  const id = "0123456789abcdef0123456789abcdef";
  const line = describeUpdate({ what: "Party", leader: true, members: 2, revision: 7, sentRevision: 6, deleted: ["Default:LFGTime_s", `x${id}`],
    updated: {
      "Default:PartyState_s": "Matchmaking",
      "Default:PartyMatchmakingInfo_j": JSON.stringify({ PartyMatchmakingInfo: { buildId: 14786821, regionId: "10.1.2.3", playlistName: "Playlist_DefaultDuo", linkCode: "secret-link" } }),
      "Default:PrimaryGameSessionId_s": id,
      "Default:GameSessionKey_s": "secret-key",
      "Default:CustomMatchKey_s": "secret-match",
      "Default:MatchmakingState_U": id,
      "urn:epic:member:dn_s": "SecretName"
    } });
  assert.equal(line, "Party update by the leader (party of 2), revision 7 (sent 6); changed: PartyState_s, PartyMatchmakingInfo_j, PrimaryGameSessionId_s, "
    + "GameSessionKey_s, CustomMatchKey_s, MatchmakingState_U, member:dn_s; removed: LFGTime_s, ?; "
    + "partystate Matchmaking, buildid 14786821, playlistname Playlist_DefaultDuo, primarygamesessionid set, matchmakingstate ?");
  assert.equal(describeUpdate({ what: "Member", leader: false, members: 2, revision: 1, updated: {}, deleted: [] }), null);
});

test("a member's readiness is logged from 16.20's own fields and from 16.30's LobbyState alike", () => {
  const line = (updated) => describeUpdate({ what: "Member", leader: true, members: 2, revision: 1, sentRevision: 1, updated, deleted: [] });
  const json = (name, value) => ({ [`Default:${name}_j`]: JSON.stringify({ [name]: value }) });
  const told = "; gamereadiness Ready, haspreloadedathena true";
  assert.ok(line({ "Default:GameReadiness_s": "Ready", "Default:HasPreloadedAthena_b": "true", "Default:MatchmakingLevel_U": "5" }).endsWith(told));
  // FFortPartyMemberRepData of 16.30 (CL-16163563, its mappings) has LobbyState, CampaignInfo and PlatformData round the same fields.
  const grouped = line({ ...json("LobbyState", { inGameReadyCheckStatus: "None", gameReadiness: "Ready", hiddenMatchmakingDelayMax: 0, hasPreloadedAthena: true }),
    ...json("CampaignInfo", { matchmakingLevel: 5, zoneInstanceId: "secret-zone" }), ...json("PlatformData", { uniqueId: "secret-id", sessionId: "secret-session" }) });
  assert.ok(grouped.endsWith(told) && !grouped.includes("secret"), grouped);
});

test("CoreV2 #1247: one log line per party or member update, none for an empty one", async () => {
  const backend = await startBackend();
  try {
    const one = await player(backend.port, "PartyLogOne");
    const party = (await post(backend.port, `${base}/parties`, one.token, createBody(one.jid, "PartyLogOne"))).body;
    const before = recentLogs().at(-1)?.seq ?? 0;
    const patch = async (route, body) => assert.equal((await request(backend.port, "PATCH", `${base}/parties/${party.id}${route}`, one.token, body)).status, 204);
    await patch("", { revision: party.revision, config: { joinability: "INVITE_ONLY" }, meta: { update: { "Default:PartyState_s": "Matchmaking" }, delete: [] } });
    await patch(`/members/${one.accountId}/meta`, { update: { "Default:LobbyState_j": JSON.stringify({ LobbyState: { gameReadiness: "Ready" } }) } });
    await patch(`/members/${one.accountId}/meta`, { update: {}, delete: [] });
    const lines = recentLogs(before).filter((line) => line.category === "Party").map((line) => line.message);
    assert.equal(lines.length, 2, lines.join("\n"));
    assert.match(lines[0], /^Party update by the leader \(party of 1\), revision \d+ \(sent \d+\); changed: PartyState_s; config: joinability; partystate Matchmaking$/);
    assert.match(lines[1], /^Member update by the leader \(party of 1\), revision \d+; changed: LobbyState_j; gamereadiness Ready$/);
    for (const line of lines) assert.ok(!line.includes(one.accountId) && !line.includes(party.id) && !line.includes("PartyLogOne"));
  } finally {
    await backend.close();
  }
});

test("CoreV2 #1247: only the captain's updates count as the party's, and its own copy comes after the answer", async () => {
  const backend = await startBackend();
  try {
    const { one, two, party } = await partyOfTwo(backend.port, ["QueueCaptain", "QueueGuest"]);
    const patch = async (player, route, body) => assert.equal((await request(backend.port, "PATCH", `${base}/parties/${party.id}${route}`, player.token, body)).status, 204);
    const current = async () => (await get(backend.port, `${base}/parties/${party.id}`, one.token)).body.revision;
    // The joins and the members' updates (getting ready) don't count.
    for (const player of [two, one]) await patch(player, `/members/${player.accountId}/meta`, { update: { "Default:LobbyState_j": "{}" }, delete: [], revision: 0 });
    assert.equal(await current(), party.revision);
    // The game sends the revision it has, and has the next one once answered.
    let revision = party.revision;
    const states = [["Default:PartyState_s", "Matchmaking"], ["Default:PartyMatchmakingInfo_j", "{}"]];
    for (const [key, value] of states) {
      await patch(one, "", { revision, config: {}, meta: { update: { [key]: value }, delete: [] } });
      revision += 1;
      const updated = await notification(two.client, "PARTY_UPDATED", (body) => key in body.party_state_updated);
      assert.equal(updated.revision, revision);
      assert.deepEqual(updated.party_state_updated, { [key]: value });
    }
    await one.client.nothing((stanza) => stanza.name === "message" && stanza.child("body")?.text().includes(type("PARTY_UPDATED")));
    for (const [index, [key]] of states.entries()) {
      const copy = await notification(one.client, "PARTY_UPDATED", (body) => key in body.party_state_updated);
      assert.equal(copy.revision, party.revision + index + 1);
    }
    // A new captain's game has the same count.
    assert.equal((await post(backend.port, `${base}/parties/${party.id}/members/${two.accountId}/promote`, one.token, {})).status, 204);
    assert.equal((await notification(one.client, "MEMBER_NEW_CAPTAIN")).account_id, two.accountId);
    assert.equal(await current(), revision);
    for (const client of [one.client, two.client]) client.close();
  } finally {
    await backend.close();
  }
});
