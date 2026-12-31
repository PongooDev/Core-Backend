import crypto from "node:crypto";
import zlib from "node:zlib";
import { everyTemplateId } from "../gamedata/templates.js";
import { defaultStats } from "../profiles/defaults.js";
import { clientSettingsBuilder, settingsPlatform } from "../services/fortnite/cloudstorage.js";

// 🟡 Core's own: an account's progress as one document, to move it between two Core backends (Core-Launcher's Move
// profile page, services/core/profiletransfer.js). JSON:
//   {
//     "format": "core-profile", "formatVersion": 1, "createdAt": "<ISO date>",
//     "profiles": { "<profileId>": { "attributes": {<stat>: value}, "items": {<itemId>: {templateId, attributes, quantity}},
//                   "core": {<Core's own notes in the profile, coreFields below>} } },
//     "stats": {playlists, days, seasons, ingested, mmr} | null,      // accounts/<id>/stats.json
//     "arena": {seasons, subgroups} | null,                           // accounts/<id>/arena.json
//     "files": [{ "area": "cloudstorage" | "clientsettings", "name", "size", "sha256", "data": "<base64 of gzip>" }]
//   }
// The account isn't named: its id is written as ownMark wherever a profile holds it, and the reader puts its own there.
// Everything a reader takes is listed in this file; the rest of a document is left out, so a new kind of data has to be
// added here (and formatVersion raised if an older reader would misread the document without it).
//
// Left out on purpose: sign-in data, bans, friends, purchases and codes made on the backend (backendStats, friend-code
// items), who sent a gift and its message, and the creative profile, whose islands move with the Islands page
// (services/dss/transfer.js).
export const profileFormat = "core-profile";
export const profileFormatVersion = 1;
export const ownMark = "{{account}}";
// The largest document sent or read, and what its files may add up to in it.
export const maxDocumentBytes = 48 * 1024 * 1024;
const maxFilesBytes = 24 * 1024 * 1024;
const maxFileBytes = 16 * 1024 * 1024;
const maxFiles = 128;
const maxItems = 30000;
const maxAttributes = 600;
const maxEntries = 20000;
const maxString = 16384;
const maxDepth = 16;
const maxNumber = 1e15;

export class ProfileTransferError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.errorCode = `errors.com.epicgames.core.profile_transfer.${code}`;
  }
}
export const refuse = (status, code, message) => new ProfileTransferError(status, code, message);
const invalid = (why) => refuse(400, "invalid", `That isn't a profile Core can read (${why})`);

const movedProfile = /^(profile0|athena|metadata|collections|collection_book_[a-z0-9_]{1,32}0|theater\d{1,2}|outpost\d{1,2})$/;
export const isMovedProfile = (profileId) => movedProfile.test(profileId);
const itemIdPattern = /^[A-Za-z0-9_:.{}-]{1,128}$/;
const templatePattern = /^[A-Za-z0-9_]{1,64}:[A-Za-z0-9_.-]{1,160}$/;
const statPattern = /^[A-Za-z][A-Za-z0-9_:.-]{0,127}$/;
const badKeys = new Set(["__proto__", "constructor", "prototype"]);

// profile0's stats that are the backend's, not the player's progress: a moved profile leaves the receiving account's own.
export const backendStats = ["mtx_purchase_history", "mtx_affiliate", "mtx_affiliate_set_time", "gift_history", "daily_purchases",
  "weekly_purchases", "monthly_purchases", "undo_timeout", "undo_cooldowns", "ban_status", "import_friends_claimed", "subscriptions"];
const isBackendStat = (name) => backendStats.includes(name);

// Codes the backend keeps a list of (friendcodes/store.js), so an item of them is worth nothing on another.
const isCodeItem = (templateId) => /^codetoken:|^consumableaccountitem:foundersfriendcode/i.test(templateId);

// Core's own notes in a profile (never sent to the game) and what each is. coreViews (the views' revisions) and
// coreEndurancePaid and coreMatches (matches of the backend's) stay behind: tests/profile-transfer.test.js checks each name in src is in one list.
export const coreFields = {
  coreBackBlings: "array",
  coreBattlePassDaily: "object", coreBattlePassSpend: "object", coreBlanketCosmetics: "array", coreBuiltInEmotes: "object", coreCareerFeats: "object",
  coreCatchReports: "object", coreCollections: "object", coreCollectionSeason: "scalar",
  coreCleanedUpSchedules: "array", coreCreativePlaytimeDay: "scalar", coreDailyPool: "scalar", coreDailyPools: "object", coreDances: "array", coreDungeonsDay: "scalar",
  coreDurabilityWaits: "array", coreEarnedCosmetics: "array", coreElderQuestWeek: "scalar", coreFortnitemares2018FounderHeroes: "scalar", coreFounders: "object", coreGrantedBanners: "array",
  coreGrantedCosmetics: "array", coreGrantedStyles: "array", coreHitTheRoadDay: "scalar", coreKurohomuraGiven: "scalar", coreLastMatchEnd: "scalar", coreMidSeasonRemoved: "array", coreMigrations: "array", coreOriginalOwner: "array",
  corePunchCardDay: "scalar", coreQuestAdvances: "array", coreQuestReports: "object", coreRandomSlots: "object", coreRazorGiven: "scalar", coreSeasonItems: "object", coreSeasonPromises: "array",
  coreSeasonRewards: "object", coreSeasons: "object", coreShopBuilds: "object", coreStashes: "object", coreStormKingDay: "scalar", coreStormKingWeek: "scalar",
  coreVariantTokens: "array", coreVentureSeason: "scalar", coreVentureSeasons: "object", coreWargamesDay: "scalar", coreWeeklyQuestWeek: "scalar", coreXpScale: "number"
};
export const coreFieldsLeft = ["coreViews", "coreEndurancePaid", "coreMatches"];

// Item classes whose ids aren't all in the builds' item data (the challenges', the gift boxes', the collections' and so on).
const openClasses = new Set(["quest", "token", "stat", "outpost", "challengebundle", "challengebundleschedule", "challengebundlecompletiontoken",
  "giftbox", "giftboxunlock", "athenaseason", "collectablefish", "itemaccesstoken", "cosmeticlocker", "eventpurchasetracker", "prerolldata", "medalspunchcard",
  "repeatabledailiescard", "collectionbookpage", "athenarewardgraph",
  "rewardeventgraphpurchasetoken", "bannertoken", "eventdependentitem", "collectedresource"]);
const isKnownItem = (templateId) => {
  const id = templateId.toLowerCase();
  return openClasses.has(id.slice(0, id.indexOf(":"))) || everyTemplateId().has(id);
};

const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
// A name as the copy has it: checked after text() too, which may leave a shorter one. null for another account's id, whose
// entry stays out.
function named(key, text) {
  const name = text(key);
  if (key.length > 256 || badKeys.has(key) || badKeys.has(name)) throw invalid("a name in it isn't allowed");
  return name || !key ? name : null;
}
const kindOf = (value) => (Array.isArray(value) ? "array" : value === null ? "null" : typeof value);
const fits = (value, kind) => kind === "any" || kindOf(value) === kind || (kind === "scalar" && ["string", "number", "boolean"].includes(typeof value))
  || (kind === "text" && (typeof value === "string" || (Array.isArray(value) && value.every((entry) => typeof entry === "string"))));

// What the stats every backend reads must be: the defaults' own kinds, and those of the stats a profile gains later. A
// favourite is an item id, or a list of them (emotes, wraps).
const laterStats = {
  rested_xp: "number", rested_xp_overflow: "number", accountLevel: "number", book_level: "number", book_xp: "number", book_purchased: "boolean",
  season_num: "number", season_match_boost: "number", season_friend_match_boost: "number", lifetime_wins: "number", past_seasons: "array",
  loadouts: "array", active_loadout_index: "number", last_applied_loadout: "string", use_random_loadout: "boolean", research_levels: "object",
  selected_hero_loadout: "string", difficulty_increase_rewards_record: "object", intro_game_played: "boolean", forced_intro_played: "string", unlock_epochs: "array"
};
function statKind(profileId, name) {
  if (name.startsWith("favorite_")) return "text";
  const value = defaultStats(profileId)[name];
  return value !== undefined ? kindOf(value) : laterStats[name] ?? "any";
}
const itemKinds = { level: "number", favorite: "boolean", variants: "array", alterations: "array", quest_state: "string", squad_id: "string",
  max_level_bonus: "number", xp: "number", locker_slots_data: "object", loadout: "object", lootList: "array", options: "array" };

// A copy of a value holding only plain JSON within the limits, its strings through text(). A document that breaks them is
// refused whole: no Core backend writes one.
function plain(value, text, depth = 0) {
  if (typeof value === "string") {
    if (value.length > maxString) throw invalid("a text in it is too long");
    return text(value);
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value) || Math.abs(value) > maxNumber) throw invalid("a number in it is out of range");
    return value;
  }
  if (typeof value === "boolean" || value === null) return value;
  if (depth >= maxDepth) throw invalid("it is nested too deeply");
  if (Array.isArray(value)) {
    if (value.length > maxEntries) throw invalid("a list in it is too long");
    return value.map((entry) => plain(entry, text, depth + 1));
  }
  if (!isObject(value)) throw invalid("it holds something that isn't data");
  const entries = Object.entries(value);
  if (entries.length > maxEntries) throw invalid("a list in it is too long");
  const copy = {};
  for (const [key, entry] of entries) {
    const name = named(key, text);
    if (name !== null) copy[name] = plain(entry, text, depth + 1);
  }
  return copy;
}

// The account's own id as ownMark and back, and no other account's: isAccount(id) tells this backend's.
const accountId = /[0-9a-f]{32}/gi;
const outgoing = (own, isAccount) => (value) => value.replace(accountId, (id) => {
  if (id.toLowerCase() === own) return ownMark;
  return isAccount(id.toLowerCase()) ? "" : id;
});
const incoming = (own, isAccount) => (value) => value
  .replace(accountId, (id) => (id.toLowerCase() !== own && isAccount(id.toLowerCase()) ? "" : id))
  .replaceAll(ownMark, own);

// A gift's sender and words aren't the player's.
function withoutSender(attributes) {
  if ("fromAccountId" in attributes) attributes.fromAccountId = "";
  if (isObject(attributes.params) && "userMessage" in attributes.params) attributes.params.userMessage = "";
}

// One item as a profile keeps it, or null for one left out (counted).
function moveItem(item, text, dropped, onlyKnown) {
  if (!isObject(item) || typeof item.templateId !== "string" || !templatePattern.test(item.templateId)) throw invalid("an item in it has no type");
  if (!Number.isInteger(item.quantity ?? 1) || (item.quantity ?? 1) < 0 || (item.quantity ?? 1) > 2147483647) throw invalid("an item's count is out of range");
  if (item.attributes !== undefined && !isObject(item.attributes)) throw invalid("an item's attributes are missing");
  if (isCodeItem(item.templateId)) {
    dropped.codes += 1;
    return null;
  }
  if (onlyKnown && !isKnownItem(item.templateId)) {
    dropped.items += 1;
    return null;
  }
  const attributes = plain(item.attributes ?? {}, text);
  for (const [name, value] of Object.entries(attributes)) {
    if (itemKinds[name] && !fits(value, itemKinds[name])) {
      delete attributes[name];
      dropped.settings += 1;
    }
  }
  withoutSender(attributes);
  return { templateId: item.templateId, attributes, quantity: item.quantity ?? 1 };
}

// The items kept aside in Core's notes (coreSeasonItems: another season's quests and passes) pass the same checks.
function moveNote(value, text, dropped, onlyKnown, depth = 0) {
  if (!isObject(value) || depth >= maxDepth) return plain(value, text, depth);
  if (Object.keys(value).length > maxEntries) throw invalid("a list in it is too long");
  const copy = {};
  for (const [key, entry] of Object.entries(value)) {
    const name = named(key, text);
    if (name === null) continue;
    if (isObject(entry) && typeof entry.templateId === "string" && isObject(entry.attributes)) {
      const item = moveItem(entry, text, dropped, onlyKnown);
      if (item) copy[name] = item;
    } else copy[name] = moveNote(entry, text, dropped, onlyKnown, depth + 1);
  }
  return copy;
}

function moveProfile(profileId, { attributes, items, core }, text, dropped, onlyKnown) {
  if (!isObject(attributes) || !isObject(items) || !isObject(core)) throw invalid(`its ${profileId} is incomplete`);
  if (Object.keys(attributes).length > maxAttributes) throw invalid(`its ${profileId} has too many settings`);
  if (Object.keys(items).length > maxItems) throw invalid(`its ${profileId} has too many items`);
  const moved = { attributes: {}, items: {}, core: {} };
  for (const [name, value] of Object.entries(attributes)) {
    if (badKeys.has(name)) throw invalid("a name in it isn't allowed");
    if (isBackendStat(name)) continue;
    const copy = plain(value, text);
    if (!statPattern.test(name) || !fits(copy, statKind(profileId, name))) dropped.settings += 1;
    // Which passes and packs were bought is progress; the receipts are the backend's.
    else moved.attributes[name] = name === "in_app_purchases" ? { fulfillmentCounts: counts(copy.fulfillmentCounts) } : copy;
  }
  for (const [itemId, item] of Object.entries(items)) {
    if (badKeys.has(itemId) || !itemIdPattern.test(itemId)) throw invalid("an item in it has no id");
    const [name, copy] = [named(itemId, text), moveItem(item, text, dropped, onlyKnown)];
    if (copy && name !== null) moved.items[name] = copy;
  }
  for (const [name, value] of Object.entries(core)) {
    if (badKeys.has(name)) throw invalid("a name in it isn't allowed");
    if (coreFieldsLeft.includes(name)) continue;
    if (!Object.hasOwn(coreFields, name) || !fits(value, coreFields[name])) dropped.settings += 1;
    else moved.core[name] = moveNote(value, text, dropped, onlyKnown);
  }
  return moved;
}

const counts = (value) => (isObject(value) ? Object.fromEntries(Object.entries(value).filter(([, count]) => Number.isInteger(count) && count >= 0)) : {});

// {<name>: number, or the same again up to `depth` levels}: the stats and Arena records are nothing else.
function numbers(value, depth) {
  if (!isObject(value) || Object.keys(value).length > maxEntries) throw invalid("its match stats are damaged");
  const copy = {};
  for (const [name, entry] of Object.entries(value)) {
    if (badKeys.has(name) || name.length > 256) throw invalid("a name in it isn't allowed");
    if (typeof entry === "number") {
      if (!Number.isFinite(entry) || Math.abs(entry) > maxNumber) throw invalid("a number in it is out of range");
      copy[name] = entry;
    } else if (depth > 0) copy[name] = numbers(entry, depth - 1);
    else throw invalid("its match stats are damaged");
  }
  return copy;
}
function moveStats(stats) {
  if (stats === null || stats === undefined) return null;
  if (!isObject(stats)) throw invalid("its match stats are damaged");
  const days = numbers(stats.days ?? {}, 2);
  const seasons = {};
  for (const [season, record] of Object.entries(isObject(stats.seasons) ? stats.seasons : {})) {
    if (!/^\d{1,3}$/.test(season) || !isObject(record)) throw invalid("its match stats are damaged");
    seasons[season] = { playlists: numbers(record.playlists ?? {}, 1), days: numbers(record.days ?? {}, 2) };
  }
  // The rating the backend finds matches by (stats/mmr.js).
  const mmr = isObject(stats.mmr) ? stats.mmr : {};
  const rated = (of) => (isObject(of) && Number.isFinite(of.rating) && Number.isInteger(of.matches)
    ? { rating: Math.min(Math.max(of.rating, 0), 100000), matches: Math.max(of.matches, 0) } : null);
  const own = rated(mmr);
  const adaptive = rated(mmr.adaptive);
  return { playlists: numbers(stats.playlists ?? {}, 1), days, seasons, ingested: numbers(stats.ingested ?? {}, 2),
    ...(own || adaptive ? { mmr: { ...own, lastmodified: Number.isFinite(mmr.lastmodified) ? mmr.lastmodified : 0, ...(adaptive ? { adaptive } : {}) } } : {}) };
}
function moveArena(arena, text) {
  if (arena === null || arena === undefined) return null;
  if (!isObject(arena)) throw invalid("its Arena record is damaged");
  const seasons = {};
  for (const [season, record] of Object.entries(isObject(arena.seasons) ? arena.seasons : {})) {
    if (!/^\d{1,3}$/.test(season) || !Number.isInteger(record?.hype) || !Number.isInteger(record?.division) || record.hype < 0 || record.hype > 1e9
      || record.division < 0 || record.division > 50) throw invalid("its Arena record is damaged");
    seasons[season] = { hype: record.hype, division: record.division, matches: [] };
  }
  return { seasons, ...(isObject(arena.subgroups) ? { subgroups: plain(arena.subgroups, text) } : {}) };
}

// The save files that are moved: the game's settings, one a platform and build (services/fortnite/cloudstorage.js), and the storm
// shields' builds, <core item id>_r<zone>_a<0|1>.sav.
export const isMovedFile = (area, name) => (area === "clientsettings" ? /^\d{7,9}(-[a-z0-9]{1,32})?\.Sav$/.test(name)
  : area === "cloudstorage" && (settingsPlatform(name) !== null || /^[A-Za-z0-9-]{1,64}_r\d{1,3}_a[01]\.sav$/i.test(name)));
const isSettings = (area, name) => area === "clientsettings" || settingsPlatform(name) !== null;

function readFile(file) {
  if (!isObject(file) || typeof file.name !== "string" || !isMovedFile(file.area, file.name)) return null;
  if (!Number.isInteger(file.size) || file.size < 1 || file.size > maxFileBytes || typeof file.data !== "string"
    || !/^[A-Za-z0-9+/]*={0,2}$/.test(file.data)) throw invalid("a save file in it is damaged");
  let data;
  try {
    data = zlib.gunzipSync(Buffer.from(file.data, "base64"), { maxOutputLength: maxFileBytes });
  } catch {
    throw invalid("a save file in it doesn't unpack");
  }
  if (data.length !== file.size || crypto.createHash("sha256").update(data).digest("hex") !== file.sha256) throw invalid("a save file in it is damaged");
  // The game's settings name the build that wrote them.
  return isSettings(file.area, file.name) && clientSettingsBuilder(data) === null ? null : { area: file.area, name: file.name, data };
}

// The document of an account: {contents (a Buffer), dropped}. source: {profiles: {<id>: the stored profile}, stats, arena,
// files: [{area, name, data}]} (profiletransfer/account.js reads it).
export function writeDocument(source, own, isAccount) {
  const text = outgoing(own, isAccount);
  const dropped = { items: 0, codes: 0, settings: 0, files: 0 };
  const profiles = {};
  for (const [profileId, profile] of Object.entries(source.profiles)) {
    const core = Object.fromEntries(Object.entries(profile).filter(([name]) => Object.hasOwn(coreFields, name)));
    profiles[profileId] = moveProfile(profileId, { attributes: profile.stats?.attributes ?? {}, items: profile.items ?? {}, core }, text, dropped, false);
  }
  const files = [];
  let filesBytes = 0;
  // The settings first, then the newest storm shield builds.
  for (const { area, name, data } of source.files) {
    const packed = data.length && data.length <= maxFileBytes ? zlib.gzipSync(data).toString("base64") : "";
    if (!packed || files.length >= maxFiles || filesBytes + packed.length > maxFilesBytes) {
      dropped.files += 1;
      continue;
    }
    filesBytes += packed.length;
    files.push({ area, name, size: data.length, sha256: crypto.createHash("sha256").update(data).digest("hex"), data: packed });
  }
  const contents = Buffer.from(JSON.stringify({ format: profileFormat, formatVersion: profileFormatVersion, createdAt: new Date().toISOString(),
    profiles, stats: moveStats(source.stats), arena: moveArena(source.arena, text), files }));
  if (contents.length > maxDocumentBytes) throw refuse(413, "too_large", "This profile is too large to move");
  return { contents, dropped };
}

// A document's bytes as {profiles, stats, arena, files, dropped} for the account `own`, or a ProfileTransferError.
export function readDocument(contents, own, isAccount) {
  if (!Buffer.isBuffer(contents) || !contents.length) throw invalid("it is empty");
  if (contents.length > maxDocumentBytes) throw refuse(413, "too_large", `A profile can't be more than ${maxDocumentBytes / 1048576} MB`);
  let document;
  try {
    document = JSON.parse(contents.toString("utf8"));
  } catch {
    throw invalid("it isn't JSON");
  }
  if (!isObject(document) || document.format !== profileFormat) throw invalid(`its format isn't ${profileFormat}`);
  if (!Number.isInteger(document.formatVersion) || document.formatVersion < 1) throw invalid("its formatVersion is missing");
  if (document.formatVersion > profileFormatVersion) {
    throw refuse(400, "newer_version", "This profile comes from a newer Core-Backend than this one. Update Core on the PC that receives it, then try again");
  }
  if (!isObject(document.profiles)) throw invalid("its profiles are missing");
  const text = incoming(own, isAccount);
  const dropped = { items: 0, codes: 0, settings: 0, files: 0 };
  const profiles = {};
  const ids = Object.keys(document.profiles);
  if (ids.length > 64) throw invalid("it has too many profiles");
  for (const profileId of ids) {
    if (!isMovedProfile(profileId)) throw invalid("it has a profile Core doesn't know");
    if (!isObject(document.profiles[profileId])) throw invalid(`its ${profileId} is incomplete`);
    profiles[profileId] = moveProfile(profileId, document.profiles[profileId], text, dropped, true);
  }
  if (!profiles.profile0 && !profiles.athena) throw invalid("it holds no progress");
  const list = document.files ?? [];
  if (!Array.isArray(list) || list.length > maxFiles) throw invalid("its save files are damaged");
  const files = new Map();
  let bytes = 0;
  for (const entry of list) {
    const file = readFile(entry);
    if (!file) {
      dropped.files += 1;
      continue;
    }
    bytes += file.data.length;
    if (bytes > 4 * maxFilesBytes) throw refuse(413, "too_large", "The save files in this profile are too large");
    files.set(`${file.area}/${file.name.toLowerCase()}`, file);
  }
  return { profiles, stats: moveStats(document.stats), arena: moveArena(document.arena, text), files: [...files.values()], dropped };
}
