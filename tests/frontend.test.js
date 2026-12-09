import { test } from "node:test";
import assert from "node:assert/strict";
import { openSession } from "../src/profiles/session.js";
import { grant } from "../src/profiles/progress.js";
import { createProfileStore } from "../src/profiles/store.js";
import { get, post, send, startBackend, userLogin } from "./helpers.js";

test("frontend requests answer in the shapes the Cert client parses", async () => {
  const backend = await startBackend();
  try {
    const { token, accountId } = await userLogin(backend.port, "CoreTest");

    const catalog = await get(backend.port, "/fortnite/api/storefront/v2/catalog?rvn=1", token);
    assert.equal(catalog.status, 200);
    assert.equal(typeof catalog.body.refreshIntervalHrs, "number");
    assert.equal(typeof catalog.body.dailyPurchaseHrs, "number");
    assert.ok(Date.parse(catalog.body.expiration) > Date.now());
    assert.deepEqual(catalog.body.storefronts.map((storefront) => storefront.name), ["CardPackStore", "CardPackStorePromo"]);

    const chat = await post(backend.port, `/fortnite/api/game/v2/chat/${accountId}/recommendGeneralChatRooms/pc`, token, {});
    assert.deepEqual(chat.body, {
      elderChatRooms: [{ roomName: "Global", currentMembersCount: 0, maxMembersCount: 1000 }],
      founderChatRooms: [{ roomName: "Founders", currentMembersCount: 0, maxMembersCount: 1000 }],
      bIsElder: false,
      bHasFounderChat: true
    });

    assert.deepEqual((await get(backend.port, `/friends/api/public/friends/${accountId}?includePending=true`, token)).body, []);
    assert.deepEqual((await get(backend.port, `/friends/api/public/blocklist/${accountId}`, token)).body, { blockedUsers: [] });
    assert.deepEqual((await get(backend.port, `/friends/api/public/list/fortnite/${accountId}/recentPlayers`, token)).body, []);
    assert.deepEqual((await get(backend.port, `/fortnite/api/game/v2/friendcodes/${accountId}/epic`, token)).body, []);

    const analytics = await send({
      host: "127.0.0.1",
      port: backend.port,
      method: "POST",
      path: "/datarouter/api/v1/public/data?SessionID=x&AppID=Fortnite.Fortnite",
      headers: { "Content-Type": "application/json" }
    }, JSON.stringify({ Events: [] }));
    assert.equal(analytics.status, 204);
  } finally {
    backend.close();
  }
});

test("GetMcpTimeForLogin returns the server time as the primary notification", async () => {
  const backend = await startBackend();
  try {
    const { token, accountId } = await userLogin(backend.port, "CoreTest");
    const path = (name) => `/fortnite/api/game/v2/profile/${accountId}/client/${name}?profileId=profile0&rvn=-1`;

    // The server's time while it answered: within the request's own start and end (a loaded test machine can take
    // seconds to answer, so not a fixed distance from now).
    const sent = Date.now();
    const time = await post(backend.port, path("GetMcpTimeForLogin"), token, {});
    const received = Date.now();
    assert.equal(time.status, 200);
    const [notification] = time.body.notifications;
    assert.equal(notification.primary, true);
    assert.equal(typeof notification.type, "string");
    const mcpTime = Date.parse(notification.mcpTime);
    assert.ok(mcpTime >= sent - 1000 && mcpTime <= received + 1000, `${notification.mcpTime} is outside the request (${new Date(sent).toISOString()} to ${new Date(received).toISOString()})`);

    const quests = await post(backend.port, path("ClientQuestLogin"), token, {});
    assert.equal(quests.status, 200);
    assert.equal(quests.body.notifications, undefined);
  } finally {
    backend.close();
  }
});

// Founders chat is a founder's: with the admin panel's founders access off, an account without Save the World gets no
// Founders room (bHasFounderChat false; 7.00+'s answer bNeedsPaidAccessForFounderChat, which 12.00's chat manager shows
// as "requires founder tier upgrade"), and one holding the founder's Token:founderchatunlock does.
test("only a founder is given the Founders chat room", async () => {
  const backend = await startBackend({ defaultFoundersAccess: false });
  try {
    const { token, accountId } = await userLogin(backend.port, "NotAFounder");
    const old = await post(backend.port, `/fortnite/api/game/v2/chat/${accountId}/recommendGeneralChatRooms/pc`, token, {});
    assert.deepEqual([old.body.founderChatRooms, old.body.bHasFounderChat], [[], false]);
    const reserved = await post(backend.port, `/fortnite/api/game/v2/chat/${accountId}/reserveGeneralChatRooms/Athena/pc`, token, {});
    assert.deepEqual([reserved.body.founderChatRooms, reserved.body.bNeedsPaidAccessForFounderChat, reserved.body.bIsFounderChatDisabled],
      [[], true, false]);
    assert.equal(reserved.body.globalChatRooms[0].roomName, "GlobalBattleRoyale");

    const session = openSession(createProfileStore(backend.dataDir), accountId);
    grant(session, "Token:founderchatunlock", 1);
    session.commit();
    const founder = await post(backend.port, `/fortnite/api/game/v2/chat/${accountId}/reserveGeneralChatRooms/Campaign/pc`, token, {});
    assert.deepEqual([founder.body.founderChatRooms.map(({ roomName }) => roomName), founder.body.bNeedsPaidAccessForFounderChat], [["Founders"], false]);
  } finally {
    backend.close();
  }
});
