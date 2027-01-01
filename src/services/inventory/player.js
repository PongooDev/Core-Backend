import fs from "node:fs";
import path from "node:path";
import express from "express";
import { requireAuth, requireDedicatedServer } from "../../accounts/auth.js";
import { sendError } from "../../errors.js";
import { readJsonOrSetAside, replaceFile } from "../../json-file.js";
import { log } from "../../log.js";

// The player inventories of Epic's sidecar (OGF), in which 16.10 (CL-15913292) keeps what Creative's Save Point device saves. The
// gameserver's USidecarInventorySys (routes from its constructor: InventoryDownloadUrl, InventoryLockUrl, ItemUpdateUrl) sends:
// - checkout (0x3691C74): POST .../lock, then GET (0x369DD5C), whose answer must hold inventoryName, the name asked for, playerId, the account,
//   and contents: an object of {<path>: value}, as flat as the updates (0x36915D4 makes an item of each key; a tree of objects is read as one
//   item, and the player's save starts over). 🟡 An inventory nobody has written yet has none: UVkPersistence makes its document itself.
// - flush (0x36998F8): POST .../update {updates: {<path>: value}}, a path per item of the contents that changed
// - checkin (0x36918AC): DELETE .../lock
// 16.00's and older builds' v1 routes are inventory.js's.
//
// UVkPersistence has two a player and project (0x6201CB8): /vk/project/<project>/system and .../app/live or .../app/playtest. The project is the
// island, as Core's gameserver names it (UFortPlayerSaveComponent::LazyInitPersistenceManager): a published island's code (live), or an own
// island's plot (playtest), so a player's saves on the two never meet.
//
// Only the DedicatedServer client may read or write one: a player's own token gets a 403 for everybody's, its own too. As for the stash, the last
// server to lock an inventory has it (Epic's sidecar held its lock beside the gameserver): a crashed server keeps no save from its player, and a
// server the player has left can't write over the newer one. Kept per account and project in <data>/accounts/<account>/creative/saves.
export const maxSaveBytes = 1024 * 1024; // one inventory, as JSON
export const maxSaves = 200; // an account's inventories; past it the one unused the longest goes
const namePattern = /^\/?vk\/project\/([0-9a-z][0-9a-z-]{0,63})\/(system|app\/(?:live|playtest))$/;
const maxDepth = 16;
const segmentPattern = /^[0-9a-z][0-9a-z._-]{0,127}$/i; // as the build checks one (0x369A5F0)
const inventoryError = (name) => `errors.com.epicgames.ogf.sidecar.inventory.${name}`;
const holderOf = (req) => [req.get("x-epic-machineid"), req.get("x-epic-processid")].filter(Boolean).join(":") || null;
const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

export const playerSaveFolder = (dataDir, accountId) => path.join(dataDir, "accounts", accountId, "creative", "saves");

// contents with the item at path ("/features/creative/payload") replaced, null taking it out. What is under the path was the old item's and goes
// with it. Null where the path isn't one.
export function withUpdate(contents, itemPath, value) {
  const keys = String(itemPath).split("/").filter(Boolean);
  if (!keys.length || keys.length > maxDepth || !keys.every((key) => segmentPattern.test(key))) return null;
  const at = `/${keys.join("/")}`;
  const next = Object.fromEntries(Object.entries(contents).filter(([key]) => key !== at && !key.startsWith(`${at}/`)));
  if (value !== null) next[at] = value;
  return next;
}

export function playerInventoryRoutes({ tokens, accounts, dataDir }) {
  const router = express.Router();
  const holders = new Map(); // the inventory's file -> the server that locked it last
  const holds = (file, req) => !holderOf(req) || !holders.has(file) || holders.get(file) === holderOf(req);

  // The inventory a request names, its slashes escaped or not.
  const withInventory = (handler) => (req, res) => {
    const accountId = String(req.params.accountId).toLowerCase();
    const name = [].concat(req.params.name ?? []).join("/");
    const [, project, kind] = namePattern.exec(name) ?? [];
    if (!project || !/^[0-9a-f]{32}$/.test(accountId)) return sendError(res, 400, inventoryError("invalid_name"), `Invalid inventory name ${name.slice(0, 128)}`);
    if (!accounts.get(accountId)) return sendError(res, 404, inventoryError("player_not_found"), `No player ${accountId}`);
    const file = path.join(playerSaveFolder(dataDir, accountId), `${project}.${kind.replace("/", "-")}.json`);
    const read = () => {
      const { contents } = readJsonOrSetAside(file, `${accountId}'s Creative save on ${project} starts over`);
      return isObject(contents) ? contents : {};
    };
    handler({ req, res, accountId, project, file, read, answer: (contents) => ({ inventoryName: name, playerId: accountId, contents }) });
  };

  const save = (file, text) => {
    const folder = path.dirname(file);
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(`${file}.tmp`, text);
    replaceFile(`${file}.tmp`, file);
    const saves = fs.readdirSync(folder).filter((entry) => entry.endsWith(".json")).map((entry) => path.join(folder, entry));
    if (saves.length <= maxSaves) return;
    const oldest = saves.filter((entry) => entry !== file).map((entry) => [fs.statSync(entry).mtimeMs, entry]).sort(([a], [b]) => a - b);
    for (const [, entry] of oldest.slice(0, saves.length - maxSaves)) fs.rmSync(entry, { force: true });
  };

  const guard = [requireAuth(tokens), requireDedicatedServer];
  const base = "/api/inventory/v2/player/:accountId/*name";
  const json = express.json({ limit: maxSaveBytes });

  const lock = withInventory(({ req, res, file, read, answer }) => {
    const holder = holderOf(req);
    if (holder) holders.set(file, holder);
    res.json(answer(read()));
  });
  const update = withInventory(({ req, res, accountId, project, file, read, answer }) => {
    if (!holds(file, req)) return sendError(res, 409, inventoryError("invalid_state"), `${accountId}'s save on ${project} is another server's now`);
    let contents = isObject(req.body?.updates) ? read() : null;
    for (const [itemPath, value] of contents ? Object.entries(req.body.updates) : []) contents = contents && withUpdate(contents, itemPath, value);
    if (!contents) return sendError(res, 400, "errors.com.epicgames.common.json_mapping_error", "updates must be {\"/<path>\": value}");
    const text = JSON.stringify({ contents });
    if (Buffer.byteLength(text) > maxSaveBytes) return sendError(res, 413, inventoryError("too_large"), `A save can't be more than ${maxSaveBytes} bytes`);
    save(file, text);
    log("Inventory", `${accountId}'s Creative save on ${project}: ${Object.keys(req.body.updates).join(", ")} (${text.length} bytes)`);
    res.json(answer(contents));
  });

  // The name's last segment is the operation, unless the name's slashes are escaped and it is one of its own.
  const operation = (name, handler) => (req, res, next) => {
    const segments = [].concat(req.params.name ?? []);
    if (segments.at(-1) !== name) return next();
    req.params.name = segments.slice(0, -1);
    return handler(req, res, next);
  };
  const withBody = (handler) => (req, res, next) => json(req, res, (error) => (error ? next(error) : handler(req, res, next)));
  for (const method of ["post", "put"]) {
    router[method](base, guard, operation("lock", lock), operation("update", withBody(update)));
  }
  router.delete(base, guard, operation("lock", withInventory(({ req, res, file }) => {
    if (holds(file, req)) holders.delete(file);
    res.status(204).end();
  })));
  router.get(base, guard, withInventory(({ res, read, answer }) => res.json(answer(read()))));

  router.use("/api/inventory/v2", (error, req, res, next) => {
    if (error?.type === "entity.too.large") return sendError(res, 413, inventoryError("too_large"), `A save can't be more than ${maxSaveBytes} bytes`);
    next(error);
  });
  return router;
}
