import { test } from "node:test";
import assert from "node:assert/strict";
import { setHardcoreModifier } from "../src/services/mcp/commands/SetHardcoreModifier.js";
import { send, startBackend, userLogin } from "./helpers.js";

// 12.00's (CL-11556442) lobby requests.
const userAgent1200 = "game=Fortnite, engine=UE4, build=++Fortnite+Release-12.00-CL-11556442";
const withClient = async (run) => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "Lobby1200");
    const headers = { "User-Agent": userAgent1200, Authorization: `bearer ${player.token}`, "Content-Type": "application/json" };
    const go = (method, urlPath, body, extra = {}) => send({ host: "127.0.0.1", port: backend.port, method, path: urlPath, headers: { ...headers, ...extra } },
      body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body));
    await run({ go, player });
  } finally {
    backend.close();
  }
};

test("12.00's SetHardcoreModifier: the lobby's empty update answers the profile; modifiers keep is_enabled", async () => {
  await withClient(async ({ go, player }) => {
    const res = await go("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/SetHardcoreModifier?profileId=athena&rvn=-1`, { updates: [] });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.profileId, "athena");
  });
  const items = { hcm: { templateId: "HardcoreModifier:hcmod_002_noreload", attributes: { is_enabled: false } },
    skin: { templateId: "AthenaCharacter:cid_001", attributes: {} } };
  const set = [];
  const tracker = { setItemAttribute: (itemId, name, value) => { set.push([itemId, name, value]); items[itemId].attributes[name] = value; } };
  setHardcoreModifier({ req: { body: { updates: [{ modifierId: "hcm", bEnabled: true }] } }, profile: { items }, tracker });
  setHardcoreModifier({ req: { body: { updates: [{ modifierId: "hcm", bEnabled: true }] } }, profile: { items }, tracker });
  setHardcoreModifier({ req: { body: { updates: [{ modifierId: "hcm", bEnabled: false }] } }, profile: { items }, tracker });
  assert.deepEqual(set, [["hcm", "is_enabled", true], ["hcm", "is_enabled", false]]);
  for (const modifierId of ["skin", "missing"]) {
    assert.throws(() => setHardcoreModifier({ req: { body: { updates: [{ modifierId, bEnabled: true }] } }, profile: { items }, tracker }),
      (error) => error.errorCode === "errors.com.epicgames.fortnite.item_not_found");
  }
});
