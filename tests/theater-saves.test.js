import { test } from "node:test";
import assert from "node:assert/strict";
import { recentLogs } from "../src/log.js";
import { dedicatedServerToken, post, send, startBackend, userLogin } from "./helpers.js";

const serverCommand = (accountId, name, profileId = "theater0") =>
  `/fortnite/api/game/v2/profile/${accountId}/dedicated_server/${name}?profileId=${profileId}&rvn=-1`;
const clientCommand = (accountId, name, profileId) => `/fortnite/api/game/v2/profile/${accountId}/client/${name}?profileId=${profileId}&rvn=-1`;
const emptyUpdate = { baseCommandRevision: 0, addRequests: [], removeRequests: [], changeQuantityRequests: [], changeAttributesRequests: [], changeStatRequests: [] };

test("a locked world profile's responses carry lockExpiration until the server unlocks it", async () => {
  const backend = await startBackend();
  try {
    const { token, accountId } = await userLogin(backend.port, "LockTest");
    const server = await dedicatedServerToken(backend.port);
    assert.equal((await post(backend.port, serverCommand(accountId, "QueryProfile"), server, {})).body.lockExpiration, undefined, "not locked yet");

    const locked = await post(backend.port, serverCommand(accountId, "LockProfiles"), server, {});
    assert.equal(locked.status, 200);
    assert.ok(Date.parse(locked.body.lockExpiration) > Date.now());

    // UMcpProfile drops its write lock on a response without lockExpiration, and only saves while locked.
    const save = await post(backend.port, serverCommand(accountId, "BatchUpdatePlayer"), server, {
      theaterItemUpdate: { ...emptyUpdate, addRequests: [{ itemId: "0A1B2C3D-4E5F-6071-8293-A4B5C6D7E8F9", templateId: "WorldItem:wooditemdata", quantity: 10, attributes: {} }] },
      outpostItemUpdate: { ...emptyUpdate, addRequests: [{ itemId: "11111111-2222-3333-4444-555555555555", templateId: "WorldItem:stoneitemdata", quantity: 3, attributes: {} }] },
      questObjectiveUpdates: []
    });
    assert.equal(save.status, 200);
    assert.ok(Date.parse(save.body.lockExpiration) > Date.now());
    const outpost = save.body.multiUpdate.find((update) => update.profileId === "outpost0");
    assert.ok(Date.parse(outpost.lockExpiration) > Date.now(), "the outpost0 part of the reply too");

    const player = await post(backend.port, clientCommand(accountId, "QueryProfile", "theater0"), token, {});
    assert.equal(player.body.lockExpiration, undefined, "the player's own requests never hold the lock");

    const unlocked = await post(backend.port, serverCommand(accountId, "UnlockProfiles"), server, {});
    assert.equal(unlocked.body.lockExpiration, undefined);
    assert.equal((await post(backend.port, serverCommand(accountId, "QueryProfile"), server, {})).body.lockExpiration, undefined);
  } finally {
    backend.close();
  }
});

test("the lock's answer brings the outpost whole to a server that has nothing of it yet", async () => {
  const backend = await startBackend();
  try {
    const { accountId } = await userLogin(backend.port, "FirstZone");
    const server = await dedicatedServerToken(backend.port);
    const lock = async (revisions) => (await send({ host: "127.0.0.1", port: backend.port, method: "POST", path: serverCommand(accountId, "LockProfiles", "theater2"),
      headers: { Authorization: `bearer ${server}`, "Content-Type": "application/json", ...(revisions ? { "X-EpicGames-ProfileRevisions": revisions } : {}) } }, "{}")).body;
    const revisions = (outpost) => JSON.stringify([{ profileId: "theater2", clientCommandRevision: -1 }, { profileId: "outpost0", clientCommandRevision: outpost },
      { profileId: "athena", clientCommandRevision: -1 }]);

    const first = await lock(revisions(-1));
    assert.deepEqual(first.multiUpdate.map(({ profileId }) => profileId), ["outpost0"], "the locked profiles alone, not athena");
    assert.equal(first.multiUpdate[0].profileChanges[0].changeType, "fullProfileUpdate");
    assert.ok(Date.parse(first.multiUpdate[0].lockExpiration) > Date.now());
    assert.equal(first.profileId, "theater2");

    assert.equal((await lock(revisions(3))).multiUpdate, undefined, "a server that has the outpost isn't sent it again");
    assert.equal((await lock()).multiUpdate, undefined);
    assert.equal((await lock("not json")).multiUpdate, undefined);
  } finally {
    backend.close();
  }
});

test("a lock that ran out comes back with its own server's next save, unless another server has taken it since", async (t) => {
  const backend = await startBackend();
  try {
    const { accountId } = await userLogin(backend.port, "StalledHost");
    const first = await dedicatedServerToken(backend.port);
    const second = await dedicatedServerToken(backend.port);
    const lock = (server) => post(backend.port, serverCommand(accountId, "LockProfiles"), server, {});
    const save = async (server) => (await post(backend.port, serverCommand(accountId, "BatchUpdatePlayer"), server,
      { theaterItemUpdate: emptyUpdate, outpostItemUpdate: emptyUpdate, questObjectiveUpdates: [] })).body.lockExpiration;
    let late = 0;
    const now = Date.now.bind(Date);
    t.mock.method(Date, "now", () => now() + late);

    await lock(first);
    late += 10 * 60 * 1000;
    assert.equal(await save(second), undefined, "another server's save doesn't bring it back");
    assert.ok(Date.parse(await save(first)) > Date.now(), "its own does");
    late += 10 * 60 * 1000;
    await lock(second);
    assert.equal(await save(first), undefined, "taken by another server");
    assert.ok(Date.parse(await save(second)) > Date.now());
    late += 10 * 60 * 1000;
    assert.equal(await save(first), undefined, "even once that one has run out");
    assert.ok(Date.parse(await save(second)) > Date.now());
    await post(backend.port, serverCommand(accountId, "UnlockProfiles"), second, {});
    late += 10 * 60 * 1000;
    assert.equal(await save(second), undefined, "given back is given back");
  } finally {
    backend.close();
  }
});

test("BatchUpdatePlayer saves the backpack the way the server sends it", async () => {
  const backend = await startBackend();
  try {
    const { accountId } = await userLogin(backend.port, "SaveTest");
    const server = await dedicatedServerToken(backend.port);
    const batch = (theaterItemUpdate) => post(backend.port, serverCommand(accountId, "BatchUpdatePlayer"), server,
      { theaterItemUpdate: { ...emptyUpdate, ...theaterItemUpdate }, outpostItemUpdate: emptyUpdate, questObjectiveUpdates: [] });
    const items = async () => (await post(backend.port, serverCommand(accountId, "QueryProfile"), server, {})).body.profileChanges[0].profile;

    const wood = "0A1B2C3D-4E5F-6071-8293-A4B5C6D7E8F9";
    assert.equal((await batch({ addRequests: [
      { itemId: wood, templateId: "WorldItem:wooditemdata", quantity: 10, attributes: { level: 1, loadedAmmo: 0, favorite: false } },
      { itemId: "AAAAAAAA-0000-0000-0000-000000000001", templateId: "Weapon:wid_assault_auto_c_ore_t00", quantity: 1, attributes: { durability: 1 } }
    ] })).status, 200);

    // The same item again (any case) replaces it; quantity, attribute and stat changes find it whatever the case.
    const second = await batch({
      addRequests: [{ itemId: wood.toLowerCase(), templateId: "WorldItem:wooditemdata", quantity: 12, attributes: { level: 1, loadedAmmo: 0, favorite: false } }],
      changeQuantityRequests: [{ itemId: wood.toLowerCase(), deltaQuantity: 3 }],
      changeAttributesRequests: [{ itemId: wood, attributes: { favorite: null, level: 2 } }],
      changeStatRequests: [{ statName: "last_save_time", statValue: "2026-10-20T00:00:00.000Z" }],
      removeRequests: [{ itemId: "FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFF" }]
    });
    assert.equal(second.status, 200, "an unknown remove doesn't fail the save");

    let profile = await items();
    const woods = Object.entries(profile.items).filter(([, item]) => item.templateId === "WorldItem:wooditemdata");
    assert.equal(woods.length, 1, "not duplicated");
    assert.equal(woods[0][1].quantity, 15);
    assert.deepEqual(woods[0][1].attributes, { level: 2, loadedAmmo: 0 }, "null removes the attribute");
    assert.equal(profile.stats.attributes.last_save_time, "2026-10-20T00:00:00.000Z");

    // Crafting used the rifle up: the server removes it by id.
    await batch({ removeRequests: [{ itemId: "aaaaaaaa-0000-0000-0000-000000000001" }] });
    profile = await items();
    assert.ok(!Object.values(profile.items).some((item) => item.templateId.startsWith("Weapon:")));
  } finally {
    backend.close();
  }
});

test("1.10's BatchUpdatePlayers saves every player in the batch to their own theater and outpost", async () => {
  const backend = await startBackend();
  try {
    const first = await userLogin(backend.port, "BatchOne");
    const second = await userLogin(backend.port, "BatchTwo");
    const server = await dedicatedServerToken(backend.port);
    const wood = (itemId, quantity) => ({ ...emptyUpdate, addRequests: [{ itemId, templateId: "WorldItem:wooditemdata", quantity, attributes: {} }] });

    const save = await post(backend.port, serverCommand(first.accountId, "BatchUpdatePlayers"), server, { updates: [
      { accountId: first.accountId, theaterNum: 0, theaterItemUpdate: wood("0A1B2C3D-0000-0000-0000-000000000001", 10), outpostNum: 0, outpostItemUpdate: emptyUpdate, questObjectiveUpdates: [] },
      { accountId: second.accountId, theaterNum: 0, theaterItemUpdate: wood("0A1B2C3D-0000-0000-0000-000000000002", 7), outpostNum: 0, outpostItemUpdate: wood("0A1B2C3D-0000-0000-0000-000000000003", 3), questObjectiveUpdates: [] }
    ] });
    assert.equal(save.status, 200);

    const query = async (accountId, profileId) => (await post(backend.port, serverCommand(accountId, "QueryProfile", profileId), server, {})).body.profileChanges[0].profile.items;
    assert.equal((await query(first.accountId, "theater0"))["0A1B2C3D-0000-0000-0000-000000000001"]?.quantity, 10);
    assert.equal((await query(second.accountId, "theater0"))["0A1B2C3D-0000-0000-0000-000000000002"]?.quantity, 7, "the other player's own theater");
    assert.equal((await query(second.accountId, "outpost0"))["0A1B2C3D-0000-0000-0000-000000000003"]?.quantity, 3);
  } finally {
    backend.close();
  }
});

test("a save built on another revision than the profile's is applied all the same, and its log line says so", async () => {
  const backend = await startBackend();
  try {
    const first = await userLogin(backend.port, "RevisionOne");
    const second = await userLogin(backend.port, "RevisionTwo");
    const server = await dedicatedServerToken(backend.port);
    const revision = async ({ accountId }) => (await post(backend.port, serverCommand(accountId, "QueryProfile"), server, {})).body.profileCommandRevision;
    const wood = "0A1B2C3D-4E5F-6071-8293-A4B5C6D7E8F9";
    const update = ({ accountId }, theaterItemUpdate, outpostItemUpdate) => ({ accountId, theaterNum: 0, outpostNum: 0, outpostItemUpdate,
      theaterItemUpdate: { ...emptyUpdate, ...theaterItemUpdate }, questObjectiveUpdates: [] });
    const save = async (updates) => {
      const after = recentLogs().at(-1)?.seq ?? 0;
      const answer = await post(backend.port, serverCommand(first.accountId, "BatchUpdatePlayers"), server, { updates });
      assert.equal(answer.status, 200);
      return recentLogs(after).map(({ message }) => message).filter((message) => message.startsWith("BatchUpdatePlayers"));
    };

    // Both on the profile's own revision: the line is as it was.
    const add = { addRequests: [{ itemId: wood, templateId: "WorldItem:wooditemdata", quantity: 10, attributes: {} }] };
    const base = await revision(first);
    let lines = await save([update(first, { ...add, baseCommandRevision: base }), update(second, { ...add, baseCommandRevision: await revision(second) })]);
    assert.equal(lines.length, 2, "one line per player's save");
    assert.ok(lines.every((line) => !line.includes("base revision")), lines.join("\n"));
    assert.equal(await revision(first), base + 1);

    // The first player's next one on the revision before it: noted for that player alone, and applied.
    const delta = { changeQuantityRequests: [{ itemId: wood, deltaQuantity: 5 }] };
    lines = await save([update(first, { ...delta, baseCommandRevision: base }), update(second, { ...delta, baseCommandRevision: await revision(second) })]);
    assert.equal(lines.length, 2);
    assert.ok(lines[0].includes(`theater0 +0 replaced 0 -0 qty 1 attrs 0 stats 0 (base revision ${base}, profile at ${base + 1}); outpost0`), lines[0]);
    assert.ok(!lines[1].includes("base revision"), lines[1]);
    const saved = (await post(backend.port, serverCommand(first.accountId, "QueryProfile"), server, {})).body.profileChanges[0].profile;
    assert.equal(Object.values(saved.items).find((item) => item.templateId === "WorldItem:wooditemdata").quantity, 15, "nothing is refused");

    // The storm shield's part has its own revision; a save that names none is no mismatch.
    lines = await save([update(first, { baseCommandRevision: undefined }, { ...emptyUpdate, baseCommandRevision: 7 })]);
    assert.equal(lines.length, 1);
    assert.match(lines[0], /^[^(]*; outpost0 [^(;]*\(base revision 7, profile at \d+\); quest updates 0$/);
  } finally {
    backend.close();
  }
});
