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

test("14.20: another player's save on the copy they joined with is kept and refused once, and the save after the new read is exact", async () => {
  const backend = await startBackend();
  try {
    const first = await userLogin(backend.port, "OutdatedOne");
    const second = await userLogin(backend.port, "OutdatedTwo");
    const server = await dedicatedServerToken(backend.port);
    const as = (agent) => (path, body) => send({ host: "127.0.0.1", port: backend.port, method: "POST", path,
      headers: { "User-Agent": agent, "Content-Type": "application/json", Authorization: `bearer ${server}` } }, JSON.stringify(body));
    const ask = as("Fortnite/++Fortnite+Release-14.20-CL-14384759 Windows/10");
    const read = async () => {
      const { profileCommandRevision: revision, profileChanges } = (await ask(serverCommand(second.accountId, "QueryProfile"), {})).body;
      return { revision, items: profileChanges[0].profile.items };
    };
    const light = "0A1B2C3D-0000-0000-0000-0000000000AA";
    const shells = "0A1B2C3D-0000-0000-0000-0000000000BB";
    const save = (theaterItemUpdate, questObjectiveUpdates = [], send_ = ask) => send_(serverCommand(first.accountId, "BatchUpdatePlayers"), { updates: [
      { accountId: first.accountId, theaterNum: 0, outpostNum: 0, theaterItemUpdate: { ...emptyUpdate, baseCommandRevision: -1 }, outpostItemUpdate: { ...emptyUpdate, baseCommandRevision: -1 }, questObjectiveUpdates: [] },
      { accountId: second.accountId, theaterNum: 0, outpostNum: 0, theaterItemUpdate: { ...emptyUpdate, ...theaterItemUpdate }, outpostItemUpdate: { ...emptyUpdate, baseCommandRevision: -1 }, questObjectiveUpdates } ] });

    // 262 bullets as they join.
    await save({ baseCommandRevision: (await read()).revision, addRequests: [{ itemId: light, templateId: "Ammo:ammodatabulletslight", quantity: 262, attributes: {} }] });
    const joined = (await read()).revision;
    // 30 fired and 8 shells found: on the revision they joined with, which is still the profile's.
    let answer = await save({ baseCommandRevision: joined, changeQuantityRequests: [{ itemId: light, deltaQuantity: -30 }], addRequests: [{ itemId: shells, templateId: "Ammo:ammodatashells", quantity: 8, attributes: {} }] });
    assert.equal(answer.status, 200);
    // 40 found and the shells used up: 272 in the bag, 10 more than when they joined.
    const after = recentLogs().at(-1)?.seq ?? 0;
    answer = await save({ baseCommandRevision: joined, changeQuantityRequests: [{ itemId: light, deltaQuantity: 10 }] }, [{ statName: "kill_husk", count: 3 }]);
    assert.equal(answer.status, 400);
    assert.match(answer.body.errorCode, /revision_outdated/);
    const lines = recentLogs(after).map(({ message }) => message).filter((message) => message.startsWith("BatchUpdatePlayers for"));
    assert.ok(lines.every((line) => line.endsWith("quest updates 0")), "the server sends the quest progress again");
    // The server reads the profiles again and sends what the bag differs by from them.
    const reread = await read();
    assert.equal(reread.items[light].quantity, 242, "the refused save's items are kept");
    answer = await save({ baseCommandRevision: reread.revision, changeQuantityRequests: [{ itemId: light, deltaQuantity: 272 - 242 }], removeRequests: [{ itemId: shells }] });
    assert.equal(answer.status, 200);
    const saved = (await read()).items;
    assert.equal(saved[light].quantity, 272);
    assert.equal(saved[shells], undefined);

    // A server that doesn't read them again isn't refused twice on one revision, and one before 13.20 never.
    const change = { baseCommandRevision: reread.revision, changeQuantityRequests: [{ itemId: light, deltaQuantity: 1 }] };
    assert.equal((await save(change)).status, 400);
    assert.equal((await save(change)).status, 200);
    assert.equal((await save({ ...change, baseCommandRevision: joined }, [], as("Fortnite/++Fortnite+Release-12.61-CL-13498980 Windows/10"))).status, 200);

    // The storm shield's save keeps the core's buildings too when it is refused.
    await post(backend.port, clientCommand(first.accountId, "CreateOrUpgradeOutpostItem", "metadata"), first.token, { templateId: "Outpost:outpostcore_pve_01" });
    const metadata = async () => Object.entries((await ask(serverCommand(first.accountId, "QueryProfile", "metadata"), {})).body.profileChanges[0].profile.items).find(([, item]) => /^Outpost:/i.test(item.templateId));
    const [outpostId] = await metadata();
    const outpostInfo = { placedBuildings: [{ buildingTag: "Outpost.Building.Core", placedTag: "Outpost.Placement.Center" }], accountsWithEditPermission: [first.accountId] };
    answer = await ask(serverCommand(first.accountId, "BatchUpdatePlayers_Outpost"), { outpostId, outpostInfo, cloudSaveInfo: { saveCount: 1, savedRecords: [] }, updates: [
      { accountId: second.accountId, theaterNum: 0, outpostNum: 0, theaterItemUpdate: { ...emptyUpdate, ...change, baseCommandRevision: (await read()).revision - 1 }, outpostItemUpdate: { ...emptyUpdate, baseCommandRevision: -1 }, questObjectiveUpdates: [] } ] });
    assert.match(answer.body.errorCode, /revision_outdated/);
    assert.deepEqual((await metadata())[1].attributes.outpost_core_info, outpostInfo);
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
