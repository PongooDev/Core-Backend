import fs from "node:fs";
import path from "node:path";
import { isServerAccountName } from "../accounts/password.js";
import { isActiveBan } from "../accounts/bans.js";
import { onTheServer } from "../builds/context.js";
import { prepareForeignTemplates } from "../gamedata/templates.js";
import { readJson, replaceFile, writeJson } from "../json-file.js";
import { log } from "../log.js";
import { openSession } from "../profiles/session.js";
import { settingsPlatform } from "../services/fortnite/cloudstorage.js";
import { backendStats, isMovedFile, isMovedProfile, readDocument, refuse, writeDocument } from "./format.js";

// 🟡 Core's own: an account's progress read as a document, replaced by one, and put back from the backup every replacement
// makes first (profiletransfer/format.js, services/core/profiletransfer.js, admin/profiletransfer.js). A backup is a plain
// copy of the account's own files, accounts/<id>/profile-backups/<time>/, which goes with the account and is in the data
// folder's own backups.
const keptBackups = 3;
const backupPattern = /^\d{8}-\d{6}-\d{3}$/;
// How long after its last request a game still counts as running, for one with no chat connection (config
// profileTransferSeenMs, the tests').
const defaultSeenMs = 2 * 60 * 1000;

const folderOf = (dataDir, accountId) => path.join(dataDir, "accounts", accountId);
const backupsOf = (dataDir, accountId) => path.join(folderOf(dataDir, accountId), "profile-backups");
const names = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir) : []);
const readIf = (file) => (fs.existsSync(file) ? readJson(file) : null);
const fileAreas = ["clientsettings", "cloudstorage"];
const recordFiles = ["stats.json", "arena.json"];

// Whether the account may move its profile: a player's, not a gameserver's.
export const isPlayerAccount = (account) => Boolean(account) && !isServerAccountName(account.displayName) && !isActiveBan(account.banned);

// Whether the account's game is on this backend now: signed in to it, or in a match (a gameserver may still save it).
export function inGame({ sessions, xmpp, locks, tokens, config }, accountId, now = Date.now()) {
  const seenMs = config?.profileTransferSeenMs ?? defaultSeenMs;
  return Boolean(xmpp?.isOnline?.(accountId)) || locks.isHeld(accountId) || sessions.findPlayer(accountId).length > 0
    || sessions.hostedBy(accountId).length > 0 || now - (tokens.lastSeen(accountId) ?? 0) < seenMs;
}
export function requireOutOfGame(context, account) {
  if (inGame(context, account.id)) {
    throw refuse(409, "in_game", `${account.displayName} is signed in to the game on this backend. Close Fortnite, wait two minutes, then try again`);
  }
}

// PC's settings first, then the other platforms', then every other file.
function settingsOrder(name) {
  const platform = settingsPlatform(name);
  return platform === null ? 2 : Number(platform !== "");
}

function moveableFiles(dataDir, accountId) {
  return fileAreas.flatMap((area) => names(path.join(folderOf(dataDir, accountId), area)).filter((name) => isMovedFile(area, name)).map((name) => {
    const file = path.join(folderOf(dataDir, accountId), area, name);
    return { area, name, file, at: fs.statSync(file).mtimeMs };
  })).sort((a, b) => settingsOrder(a.name) - settingsOrder(b.name)
    || fileAreas.indexOf(a.area) - fileAreas.indexOf(b.area) || b.at - a.at);
}

const vbucks = (profile) => Object.values(profile?.items ?? {}).filter((item) => /^currency:mtx/i.test(item.templateId)).reduce((sum, item) => sum + (item.quantity ?? 0), 0);
const cosmetics = (profile) => Object.values(profile?.items ?? {}).filter((item) => /^athena(?!season)|^cosmeticvarianttoken/i.test(item.templateId)).length;
const summarize = (profile0, athena) => ({
  battleRoyaleLevel: profile0 || athena ? athena?.stats?.attributes?.level ?? null : null,
  saveTheWorldLevel: profile0?.stats?.attributes?.level ?? null,
  vbucks: vbucks(profile0),
  cosmetics: cosmetics(athena)
});

// What the player is shown before a profile is replaced: null for an account with none yet.
export function profileSummary({ profiles }, accountId) {
  const [profile0, athena] = ["profile0", "athena"].map((id) => (profiles.exists(accountId, id) ? profiles.read(accountId, id) : null));
  return profile0 || athena ? summarize(profile0, athena) : null;
}

const isAccount = ({ accounts }) => (id) => Boolean(accounts.get(id));

// The account's profile as a document: {contents, dropped}.
export function exportProfile(context, account) {
  requireOutOfGame(context, account);
  const { profiles, dataDir } = context;
  const ids = profiles.ids(account.id).filter(isMovedProfile);
  if (!ids.includes("profile0") && !ids.includes("athena")) {
    throw refuse(409, "empty", `${account.displayName} has no progress on this backend yet`);
  }
  const { contents, dropped } = writeDocument({
    // As the files hold them: one in the store's memory may still have fields set to undefined.
    profiles: Object.fromEntries(ids.map((id) => [id, JSON.parse(JSON.stringify(profiles.read(account.id, id)))])),
    stats: readIf(path.join(folderOf(dataDir, account.id), "stats.json")),
    arena: readIf(path.join(folderOf(dataDir, account.id), "arena.json")),
    files: moveableFiles(dataDir, account.id).map(({ area, name, file }) => ({ area, name, data: fs.readFileSync(file) }))
  }, account.id, isAccount(context));
  log("Profile move", `${account.displayName}'s profile was read to be moved (${ids.length} profiles, ${contents.length} bytes)`);
  return { contents, dropped };
}

const stamp = (now) => now.toISOString().replace(/[-:]/g, "").replace("T", "-").replace(".", "-").slice(0, 19);

// A copy of everything a replacement changes. Returns the backup's id.
function backUp({ profiles, dataDir }, account, reason) {
  const from = folderOf(dataDir, account.id);
  let now = new Date();
  while (fs.existsSync(path.join(backupsOf(dataDir, account.id), stamp(now)))) now = new Date(now.getTime() + 1);
  const id = stamp(now);
  const to = path.join(backupsOf(dataDir, account.id), id);
  const making = `${to}.tmp`;
  fs.rmSync(making, { recursive: true, force: true });
  fs.mkdirSync(path.join(making, "profiles"), { recursive: true });
  for (const profileId of profiles.ids(account.id).filter(isMovedProfile)) {
    fs.copyFileSync(path.join(from, "profiles", `${profileId}.json`), path.join(making, "profiles", `${profileId}.json`));
  }
  for (const name of recordFiles) if (fs.existsSync(path.join(from, name))) fs.copyFileSync(path.join(from, name), path.join(making, name));
  for (const { area, name, file } of moveableFiles(dataDir, account.id)) {
    fs.mkdirSync(path.join(making, area), { recursive: true });
    fs.cpSync(file, path.join(making, area, name), { preserveTimestamps: true });
  }
  writeJson(path.join(making, "info.json"), { created: now.toISOString(), reason, summary: profileSummary({ profiles }, account.id) });
  fs.renameSync(making, to);
  return id;
}

// The account's backups, newest first: [{id, created, reason: "replaced" | "restored", summary}].
export function listBackups({ dataDir }, accountId) {
  return names(backupsOf(dataDir, accountId)).filter((name) => backupPattern.test(name)).sort().reverse().flatMap((id) => {
    try {
      const { created, reason, summary } = readJson(path.join(backupsOf(dataDir, accountId), id, "info.json"));
      return [{ id, created, reason, summary: summary ?? null }];
    } catch {
      return [];
    }
  });
}
const trimBackups = ({ dataDir }, accountId) => {
  for (const { id } of listBackups({ dataDir }, accountId).slice(keptBackups)) {
    fs.rmSync(path.join(backupsOf(dataDir, accountId), id), { recursive: true, force: true, maxRetries: 3, retryDelay: 50 });
  }
};

// Puts a whole set of an account's progress in place of the one it has: profiles {<id>: the stored form}, stats, arena
// ({} or null: none) and files. Each profile's revision goes past the old one's, so a game that knew the old profile takes the new.
function put({ profiles, stats, dataDir }, account, next) {
  const folder = folderOf(dataDir, account.id);
  for (const profileId of profiles.ids(account.id).filter(isMovedProfile)) {
    if (!next.profiles[profileId]) profiles.remove(account.id, profileId);
  }
  for (const [profileId, profile] of Object.entries(next.profiles)) {
    const old = profiles.exists(account.id, profileId) ? readRevisions(profiles, account.id, profileId) : { rvn: 0, commandRevision: 0 };
    delete profile.coreViews;
    profiles.save({ ...profile, profileId, accountId: account.id, rvn: Math.max(old.rvn, profile.rvn ?? 0) + 1,
      commandRevision: Math.max(old.commandRevision, profile.commandRevision ?? 0) + 1 });
  }
  stats.replace(account.id, next.stats);
  const arena = path.join(folder, "arena.json");
  if (next.arena) writeJson(arena, next.arena);
  else fs.rmSync(arena, { force: true });
  for (const { file } of moveableFiles(dataDir, account.id)) fs.rmSync(file, { force: true });
  for (const { area, name, data, at } of next.files) {
    const target = path.join(folder, area, name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(`${target}.tmp`, data);
    replaceFile(`${target}.tmp`, target);
    if (at) fs.utimesSync(target, at, at);
  }
}
// A damaged profile file doesn't stand in the way of what replaces it.
function readRevisions(profiles, accountId, profileId) {
  try {
    const profile = profiles.read(accountId, profileId);
    const views = Object.values(profile.coreViews ?? {});
    const most = (key) => Math.max(0, profile[key] ?? 0, ...views.map((view) => view?.[key] ?? 0));
    return { rvn: most("rvn"), commandRevision: most("commandRevision") };
  } catch {
    return { rvn: 0, commandRevision: 0 };
  }
}

function putBack(context, account, backupId) {
  const dir = path.join(backupsOf(context.dataDir, account.id), backupId);
  put(context, account, {
    profiles: Object.fromEntries(names(path.join(dir, "profiles")).filter((name) => name.endsWith(".json")).map((name) => [name.slice(0, -5), readJson(path.join(dir, "profiles", name))])),
    stats: readIf(path.join(dir, "stats.json")),
    arena: readIf(path.join(dir, "arena.json")),
    files: fileAreas.flatMap((area) => names(path.join(dir, area)).filter((name) => isMovedFile(area, name))
      .map((name) => ({ area, name, data: fs.readFileSync(path.join(dir, area, name)), at: fs.statSync(path.join(dir, area, name)).mtime })))
  });
}

// The document in place of the account's progress. The account keeps its id, name, sign-in and friends, and what the backend
// counts for itself (backendStats). Returns {backupId, summary, dropped}.
export async function importProfile(context, account, contents) {
  await prepareForeignTemplates();
  const { profiles } = context;
  const incoming = readDocument(contents, account.id, isAccount(context));
  // From here to the end nothing else runs, so no request sees half of it.
  requireOutOfGame(context, account);
  const before = profiles.exists(account.id, "profile0") ? profiles.read(account.id, "profile0").stats?.attributes ?? {} : {};
  const now = new Date().toISOString();
  const next = Object.fromEntries(Object.entries(incoming.profiles).map(([profileId, { attributes, items, core }]) => [profileId, {
    profileId, accountId: account.id, created: now, updated: now, rvn: 0, wipeNumber: 1, version: "core", commandRevision: 0,
    stats: { attributes }, items, ...core
  }]));
  if (next.profile0) {
    const { attributes } = next.profile0.stats;
    for (const name of backendStats) if (before[name] !== undefined) attributes[name] = before[name];
    // Purchases made before can't be returned once what they gave is gone (store/refunds.js).
    if (attributes.mtx_purchase_history) attributes.mtx_purchase_history = { ...attributes.mtx_purchase_history, purchases: [] };
    attributes.in_app_purchases = { ...(before.in_app_purchases ?? { receipts: [] }), fulfillmentCounts: attributes.in_app_purchases?.fulfillmentCounts ?? {} };
  }
  const backupId = backUp(context, account, "replaced");
  try {
    put(context, account, { profiles: next, stats: incoming.stats, arena: incoming.arena, files: incoming.files });
    // Read once as the panel reads any account's, no game asking: a profile that can't be is put back at once.
    onTheServer(() => {
      const session = openSession(profiles, account.id, { setUp: false });
      for (const profileId of Object.keys(next)) session.profile(profileId);
    });
  } catch (error) {
    putBack(context, account, backupId);
    fs.rmSync(path.join(backupsOf(context.dataDir, account.id), backupId), { recursive: true, force: true });
    log("Profile move", `${account.displayName}'s new profile couldn't be used and the old one was put back: ${error.message}`);
    throw refuse(400, "invalid", "That profile couldn't be read by this backend. Nothing was changed");
  }
  trimBackups(context, account.id);
  log("Profile move", `${account.displayName}'s profile was replaced by a moved one (${Object.keys(next).length} profiles, ${incoming.files.length} files; left out: `
    + `${incoming.dropped.items} unknown items, ${incoming.dropped.settings} settings, ${incoming.dropped.files} files). The old one is backup ${backupId}`);
  return { backupId, summary: profileSummary(context, account.id), dropped: incoming.dropped };
}

// A backup in place of what the account has now, which is backed up first, so a restore can be undone too.
export function restoreBackup(context, account, backupId) {
  if (!listBackups(context, account.id).some(({ id }) => id === backupId)) throw refuse(404, "backup_not_found", "That backup isn't there any more");
  requireOutOfGame(context, account);
  const current = backUp(context, account, "restored");
  try {
    putBack(context, account, backupId);
  } catch (error) {
    putBack(context, account, current);
    log("Profile move", `${account.displayName}'s backup ${backupId} couldn't be restored: ${error.message}`);
    throw refuse(500, "restore_failed", "That backup couldn't be read. Nothing was changed");
  }
  trimBackups(context, account.id);
  log("Profile move", `${account.displayName}'s profile was put back from backup ${backupId}; the one it replaced is backup ${current}`);
  return { backupId: current, summary: profileSummary(context, account.id) };
}
