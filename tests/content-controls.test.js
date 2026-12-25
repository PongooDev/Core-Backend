import { test } from "node:test";
import assert from "node:assert/strict";
import { maxWrongPins } from "../src/services/contentcontrols/users.js";
import { get, post, send, startBackend, userLogin } from "./helpers.js";

// Core-Backend #444: 9.20+'s FOnlineContentControlsServiceMcp::DownloadUser, GET /content-controls/{accountId}.
const userAgent = "game=Fortnite, engine=UE4, build=++Fortnite+Release-9.21-CL-6922310";

const downloadUser = (port, accountId, token) => {
  const headers = { "User-Agent": userAgent };
  if (token) headers.Authorization = `bearer ${token}`;
  return send({ host: "127.0.0.1", port, method: "GET", path: `/content-controls/${accountId}`, headers });
};

test("content-controls answers the user with no parental controls set", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "ContentControlsPlayer");

    const response = await downloadUser(backend.port, player.accountId, player.token);
    // No user, not a user with the flag off: the client takes any success as controls on (PongooDev/CoreV2#819).
    assert.equal(response.status, 404);
    assert.match(response.body.errorCode, /onlinecontentcontrolsservicemcp\.user_not_found$/);

    assert.equal((await downloadUser(backend.port, player.accountId)).status, 401);
  } finally {
    backend.close();
  }
});

test("content-controls: create the user with a PIN, verify it, save and serve the rules, and the admin clears it", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "ContentControlsParent");
    const id = player.accountId;
    const rulesPath = `/content-controls/${id}/rules/namespaces/fn`;

    assert.equal((await post(backend.port, "/content-controls", player.token, { principalId: id, pin: "1234", pinConfirm: "4321" })).status, 400);
    const created = await post(backend.port, "/content-controls", player.token, { principalId: id, pin: "1234", pinConfirm: "1234" });
    assert.equal(created.status, 200);
    assert.equal(created.body.data.contentControlsEnabled, true);
    assert.equal((await post(backend.port, "/content-controls", player.token, { principalId: id, pin: "5555", pinConfirm: "5555" })).status, 409);

    const user = await downloadUser(backend.port, id, player.token);
    assert.deepEqual(user.body.data, { principalId: id, ageGate: 0, contentControlsEnabled: true, pinGatedPurchasingEnabled: true });

    assert.equal((await post(backend.port, `/content-controls/${id}/verify-pin`, player.token, { pin: "1234" })).status, 204);
    const wrong = await post(backend.port, `/content-controls/${id}/verify-pin`, player.token, { pin: "0000" });
    assert.equal(wrong.status, 403);
    assert.match(wrong.body.errorCode, /onlinecontentcontrolsservicemcp/);

    assert.equal((await post(backend.port, rulesPath, player.token, { pin: "0000", canUseVoiceChat: false })).status, 403);
    const updated = await post(backend.port, rulesPath, player.token, { pin: "1234", canUseVoiceChat: false, playtimeReportingFrequency: "weekly", bogus: 1 });
    assert.equal(updated.status, 200);
    const rules = (await get(backend.port, rulesPath, player.token)).body.data.result;
    assert.equal(rules.canUseVoiceChat, false);
    assert.equal(rules.playtimeReportingFrequency, "weekly");
    assert.equal(rules.allowedToMakePurchases, true);
    assert.equal("bogus" in rules, false);

    const other = await userLogin(backend.port, "ContentControlsOther");
    assert.equal((await post(backend.port, `/content-controls/${id}/verify-pin`, other.token, { pin: "1234" })).status, 403);

    const admin = await post(backend.port, `/admin/api/accounts/${id}/content-controls/clear`, undefined, {});
    assert.equal(admin.status, 200);
    assert.equal(admin.body.contentControls, null);
    assert.equal((await downloadUser(backend.port, id, player.token)).status, 404);
    assert.equal((await get(backend.port, rulesPath, player.token)).body.data.result.canUseVoiceChat, true);
  } finally {
    backend.close();
  }
});

test("content-controls: 14.20's rules are kept: controls turned off, text chat and user generated content", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "ContentControlsLater");
    const id = player.accountId;
    const rulesPath = `/content-controls/${id}/rules/namespaces/fn`;
    const rulesOf = async () => (await get(backend.port, rulesPath, player.token)).body.data.result;

    await post(backend.port, "/content-controls", player.token, { principalId: id, pin: "1234", pinConfirm: "1234" });
    // Left out, the client would read them as false and "none": no text chat, no Creative islands of others.
    const { disabled, canUseTextChat, ugcViewing, ugcSharing } = await rulesOf();
    assert.deepEqual({ disabled, canUseTextChat, ugcViewing, ugcSharing }, { disabled: false, canUseTextChat: true, ugcViewing: "all", ugcSharing: "all" });

    await post(backend.port, rulesPath, player.token, { pin: "1234", canUseTextChat: false, ugcViewing: "none", ugcSharing: "none" });
    await post(backend.port, rulesPath, player.token, { pin: "1234", disabled: true });
    const saved = await rulesOf();
    assert.deepEqual([saved.disabled, saved.canUseTextChat, saved.ugcViewing, saved.ugcSharing], [true, false, "none", "none"]);
    // The user stays, for "Re-enable".
    assert.equal((await downloadUser(backend.port, id, player.token)).status, 200);
    await post(backend.port, rulesPath, player.token, { pin: "1234", disabled: false });
    assert.equal((await rulesOf()).disabled, false);
  } finally {
    backend.close();
  }
});

test("content-controls: five wrong PINs in a row refuse every PIN for a while, sent at once or not", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "ContentControlsGuesser");
    const id = player.accountId;
    const verify = (pin) => post(backend.port, `/content-controls/${id}/verify-pin`, player.token, { pin });
    await post(backend.port, "/content-controls", player.token, { principalId: id, pin: "1234", pinConfirm: "1234" });

    for (let i = 0; i < maxWrongPins - 1; i++) assert.match((await verify("0000")).body.errorCode, /invalid_pin$/);
    // A right one starts the count again.
    assert.equal((await verify("1234")).status, 204);

    const answers = await Promise.all(Array.from({ length: maxWrongPins + 3 }, () => verify("0000")));
    assert.equal(answers.filter(({ body }) => /invalid_pin$/.test(body.errorCode)).length, maxWrongPins);
    const refused = await verify("1234");
    assert.equal(refused.status, 403);
    assert.equal(refused.body.errorCode, "errors.com.epicgames.content_controls.too_many_pin_attempts");
    const rules = await post(backend.port, `/content-controls/${id}/rules/namespaces/fn`, player.token, { pin: "1234", disabled: true });
    assert.equal(rules.body.errorCode, "errors.com.epicgames.content_controls.too_many_pin_attempts");
  } finally {
    backend.close();
  }
});
