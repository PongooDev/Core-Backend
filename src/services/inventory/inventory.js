import express from "express";
import { requireAuth, requireDedicatedServer, requireOwnAccount } from "../../accounts/auth.js";
import { currentBuild } from "../../builds/context.js";
import { buildVersions } from "../../builds/detect.js";
import { sendError } from "../../errors.js";
import { log } from "../../log.js";
import { matchBuildOf, sourceOf } from "../../matchmaking/sessions.js";
import { collectionSeasonOf } from "../../profiles/collections.js";
import { openSession } from "../../profiles/session.js";

// Epic's inventory service, which keeps the gold bars (globalcash) between matches from 15.00 (CL-14835335) on. Only the gameserver talks to
// it: 15.00's client has no route of its own for it, 15.10's one to look at its own. UFortControllerComponent_InventoryService::RequestGlobalCurrencyStash (0x1FCB660) asks for
// the player's "stash" inventory, whose name is "<account id>/stash" ("%s/%s", 0x27DCA60), and its balance is the item "/globalcash" (0x1FBBD80).
// USidecarInventorySys's routes (0xFFACC0): /api/inventory/v1/`inventory_name, .../lock and .../update, and .../*/release-all.
// - checkout: .../lock, then GET (0xFFDAD0), whose answer is {id: the name asked for, contents: {globalcash: n}} (0x1009790: another id is refused)
// - flush: .../update {updates: {"/globalcash": n}} (0x1004FB0), the balance itself, not a difference
// - checkin: DELETE .../lock (0xFFC790)
// 🟡 The verbs of lock and update aren't read (POST and PUT both work), and the contents' nesting is what 15.00's parser walks by path.
// Epic's sidecar ran next to the gameserver and held the lock; here the last server to lock a stash has it, so a server that crashed never keeps
// a player's bars from them, and one the player left can't write over their next match. X-Epic-MachineID and X-Epic-ProcessID (0xFFE980) tell
// servers apart; a request with neither is taken. Each season has a stash of its own: 🟡 Epic emptied it when a season ended.
export const firstStashSeason = 15;
const maxGlobalCash = 10000; // AthenaGameData Default.ResourceWadCap, the stack Athena_WadsItemData may hold
const inventoryError = (name) => `errors.com.epicgames.ogf.sidecar.inventory.${name}`;

const holderOf = (req) => [req.get("x-epic-machineid"), req.get("x-epic-processid")].filter(Boolean).join(":") || null;

export function inventoryRoutes({ tokens, accounts, profiles, sessions }) {
  const router = express.Router();
  const holders = new Map(); // inventory name -> the server that locked it last

  // The stash a request names: "<account id>/stash", its slash escaped or not.
  const withStash = (handler) => (req, res) => {
    const accountId = String(req.params.accountId).toLowerCase();
    if (!accounts.get(accountId)) return sendError(res, 404, inventoryError("invalid_name"), `No inventory ${accountId}/stash`);
    const build = [String(req.body?.build ?? req.query.build ?? ""), currentBuild(), matchBuildOf(sessions, accountId, sourceOf(sessions, req))]
      .find((id) => id && Object.hasOwn(buildVersions, id));
    const season = build ? collectionSeasonOf(build) : null;
    if (!(season >= firstStashSeason)) return sendError(res, 409, inventoryError("invalid_state"), `Builds before Season ${firstStashSeason} have no stash`);
    const session = openSession(profiles, accountId);
    const tracker = session.profile("athena");
    const stash = tracker.profile.coreStashes?.[season] ?? { globalcash: 0 };
    handler({ req, res, accountId, name: `${accountId}/stash`, stash, save(next) {
      tracker.profile.coreStashes = { ...tracker.profile.coreStashes, [season]: next };
      tracker.noted = true;
      session.commit();
    } });
  };
  const answer = (name, contents) => ({ id: name, contents });
  const guard = [requireAuth(tokens), requireDedicatedServer];
  const paths = (end = "") => [`/api/inventory/v1/:accountId/stash${end}`, `/api/inventory/v1/:accountId%2Fstash${end}`, `/api/inventory/v1/:accountId%2fstash${end}`];
  // The lock is the last one's to take it. holds: whether the request's server may still write.
  const holds = (name, req) => !holderOf(req) || !holders.has(name) || holders.get(name) === holderOf(req);

  router.delete("/api/inventory/v1/*any/release-all", guard, (req, res) => {
    const holder = holderOf(req);
    for (const [name, held] of holders) if (held === holder) holders.delete(name);
    res.status(204).end();
  });
  router.post("/api/inventory/v1/*any/release-all", guard, (req, res) => {
    const holder = holderOf(req);
    for (const [name, held] of holders) if (held === holder) holders.delete(name);
    res.status(204).end();
  });

  router.get(paths(), guard, withStash(({ res, name, stash }) => res.json(answer(name, stash))));

  // 15.10's client reads its own bars (DefaultGame.ini's InventorySnapshotUrl, new in it, FortInventorySnapshot {Stash: FJsonObjectWrapper}).
  // 🟡 No answer of Epic's is known: the stash's contents as the game server reads them.
  router.get("/fortnite/api/game/v2/br-inventory/account/:accountId", requireAuth(tokens), requireOwnAccount, withStash(({ res, stash }) => res.json({ stash })));

  const lock = withStash(({ req, res, name, stash }) => {
    const holder = holderOf(req);
    if (holder) holders.set(name, holder);
    res.json(answer(name, stash));
  });
  router.post(paths("/lock"), guard, lock);
  router.put(paths("/lock"), guard, lock);
  router.delete(paths("/lock"), guard, withStash(({ req, res, name }) => {
    if (holds(name, req)) holders.delete(name);
    res.status(204).end();
  }));

  const update = withStash(({ req, res, accountId, name, stash, save }) => {
    if (!holds(name, req)) return sendError(res, 409, inventoryError("invalid_state"), `${name} is another server's now`);
    const updates = req.body?.updates;
    const [path, value] = Object.entries(updates && typeof updates === "object" ? updates : {}).find(([key]) => key.replace(/^\//, "").toLowerCase() === "globalcash") ?? [];
    if (!path || !Number.isInteger(value) || value < 0) {
      return sendError(res, 400, "errors.com.epicgames.common.json_mapping_error", "updates must be {\"/globalcash\": a whole number, 0 or more}");
    }
    const next = { ...stash, globalcash: Math.min(value, maxGlobalCash) };
    if (next.globalcash !== stash.globalcash) {
      save(next);
      log("Inventory", `${accountId}'s bars: ${stash.globalcash} -> ${next.globalcash}`);
    }
    res.json(answer(name, next));
  });
  router.post(paths("/update"), guard, update);
  router.put(paths("/update"), guard, update);

  return router;
}
