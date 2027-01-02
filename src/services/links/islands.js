import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { readJson, replaceFile, writeJson } from "../../json-file.js";
import { creativeIslandLtms, creativeLtmCodes, hasLtm, ltmOn } from "../../events/ltms.js";
import { log } from "../../log.js";

// Published Creative islands (PongooDev/CoreV2#488): the links service's links of type Creative:Island, each a copy of a
// player's island that anyone can visit by its code (the link's mnemonic), and the hub's featured islands.
//
// What 7.10 (CL-4667333, IDA 13338) reads of a link (FOnlineLinksServiceMcp; the link's serializer 0x507CA0): accountId,
// creatorName, mnemonic, linkType and metadata, a map of strings. Its server loads a link's island
// (UFortLevelSaveComponent's mnemonic load 0xF7EF90, its link answer 0xF82EC0) from the metadata's islandType, the
// primary asset id ("CreativePlot:<name>", split at ':' by 0xE7BA30) of the island's plot definition (its playset streams
// in first), and _filePath, the island's file on the DSS (LoadFromDssAsync 0xF7DF50 downloads it from the creative app);
// the rift shows title (0xF7B160) and tagline (0xF7B7D0) and the link's creatorName. The publish path the server's own
// (stripped) publish wrote to is "islands/public/%s/%s/%s.island" (its format string, 0x3D02448, no code reference left):
// Core fills it with the owner's account id, the code and the link's version.
//
// A code is twelve digits in three groups of four ("1234-5678-9012", Epic's island codes). Each publish of a code is a
// new version of its link; republishing an island keeps its code (one link per island of an owner, as Epic's links kept
// a mnemonic per published island) and moves to a new version. Only an enabled Support-A-Creator creator may publish
// (the links service's errors.com.epicgames.links.creator_name_required, which 7.10's CreateLink answer reads, 0x4A0390:
// Epic gave island codes to Support-A-Creator members first, Update v7.01), and the link's creatorName is their creator
// code.
export const islandLinkType = "Creative:Island";
export const linksNamespace = "fn";
// The hub's featured island spaces: CP_Island_GroupMaster's (10.40 CL-9380822, 11.00 CL-9603448) FortVolumeActor17-22,
// whose UFortLevelSaveComponent::LinkCodeNumberToAutoLoad is 0-5 (7.01's hub had four, 16.20's
// CP_Island_GroupMaster_V2 has four). Only the first four get a code (PongooDev/CoreV2#1255): they have a plot of their
// own and a console, and stay open without a code. The fifth and sixth (BGA_Featured05 and 06) have neither: they open on
// a code only, and the game then shows the island's template name ("Island60x60") for its title.
export const maxFeatured = 4;
export const maxTitle = 40;
export const maxTagline = 150;
export const maxIntroduction = 1024;
export const maxLocale = 10;
const mnemonicPattern = /^\d{4}-\d{4}-\d{4}$/;

// A code as typed (digits with or without dashes, or spaces), as the service keeps it, or null.
export function normalizeMnemonic(value) {
  const digits = String(value ?? "").replace(/[\s-]/g, "");
  if (!/^\d{12}$/.test(digits)) return null;
  return `${digits.slice(0, 4)}-${digits.slice(4, 8)}-${digits.slice(8)}`;
}
export const isMnemonic = (value) => mnemonicPattern.test(String(value ?? ""));

// The DSS path of a published island's version (the game's islands/public/%s/%s/%s.island).
export const publicIslandPath = (accountId, mnemonic, version) => `islands/public/${accountId}/${mnemonic}/${version}.island`;

// An island's picture (PongooDev/CoreV2#1087). The links service's metadata names it image_url (12.21 CL-12353830's link
// parser 0xFFFF80095F3B3EC0 reads image_url, image_url_cn on a Chinese client, youtube_video_id and generated_image_urls'
// url_m), and the rift (UFortPortalComponent, 0xFFFF80095F51A9E0) and the island code screen download it with a plain GET
// (Athena.AllowCreativePortalThumbnailDownloads, default 1; PNG or JPEG). Epic's own pictures were made by its services:
// the in-game screenshot (cvar Creative.EnablePreviewScreenshot, default 0) only sends the server the camera
// (ServerUpdateUserCameraPreview), and Epic rendered generated_image_urls from it, which Core can't. So an island's
// picture is the admin panel's (an http(s) URL or an upload this backend hosts, link.imageUrl), else the thumbnail of
// the island's YouTube video (the publish menu's video, FCreativePublishOptions::UserYoutubeVideoId, 7.40+), as Epic's
// tiles showed for an island with a video. 🟡 The thumbnail address is YouTube's own (img.youtube.com/vi/<id>/hqdefault.jpg,
// a 480x360 JPEG); the backend never downloads it.
const youtubeIdPattern = /^[A-Za-z0-9_-]{11}$/;
// A YouTube video id from what the player typed: the id itself (the game's "Not a valid YouTube video slug." check), or a
// watch, short or youtu.be link; "" for anything else.
export function youtubeVideoIdOf(value) {
  const text = String(value ?? "").trim();
  if (youtubeIdPattern.test(text)) return text;
  const match = /(?:[?&]v=|youtu\.be\/|\/shorts\/|\/embed\/)([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])/.exec(text);
  return match ? match[1] : "";
}
export const youtubeThumbnailUrl = (videoId) => (youtubeIdPattern.test(String(videoId ?? "")) ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg` : "");
// The picture a link shows, as stored: the admin's, else its video's thumbnail, else "".
export const linkImageOf = (link) => link?.imageUrl || youtubeThumbnailUrl(link?.youtubeVideoId);

const clean = (value, max) => String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);

export function createIslandLinkStore(dataDir) {
  const file = path.join(dataDir, "creative", "links.json");
  let state = null;
  const load = () => {
    if (state) return state;
    try {
      state = readJson(file);
    } catch {
      state = {};
    }
    if (!state || typeof state !== "object" || !state.links || typeof state.links !== "object") state = { links: {} };
    // Codes saved for a fifth and sixth rift (two more slots until 2027-01) are kept, and not sent.
    const saved = sanitizeFeatured(state.featured, Infinity) ?? [];
    state.featured = saved.slice(0, maxFeatured);
    state.featuredUnused = sanitizeFeatured([...saved.slice(maxFeatured), ...(Array.isArray(state.featuredUnused) ? state.featuredUnused : [])], Infinity)
      .filter((code) => !state.featured.includes(code));
    if (!state.suggestion || typeof state.suggestion !== "object") state.suggestion = {};
    state.suggestion.schedule = sanitizeSchedule(state.suggestion.schedule);
    return state;
  };
  const save = () => writeJson(file, load());
  // Where a published island's file is kept: <data>/creative/public/<owner>/<code>/<version>.island.
  const publicFile = (accountId, mnemonic, version) => path.join(dataDir, "creative", "public", accountId, mnemonic, `${version}.island`);

  function newMnemonic() {
    const { links } = load();
    for (;;) {
      const digits = String(crypto.randomInt(0, 1e6)).padStart(6, "0") + String(crypto.randomInt(0, 1e6)).padStart(6, "0");
      const mnemonic = normalizeMnemonic(digits);
      if (!digits.startsWith("0000") && !links[mnemonic]) return mnemonic;
    }
  }

  const get = (mnemonic) => load().links[normalizeMnemonic(mnemonic) ?? ""] ?? null;
  const list = () => Object.values(load().links).sort((a, b) => String(b.published).localeCompare(String(a.published)));
  const byAuthor = (accountId) => list().filter((link) => link.accountId === accountId);
  const ofIsland = (accountId, plotItemId) => list().find((link) => link.accountId === accountId && link.plotItemId === plotItemId) ?? null;
  // The file of a link's current version, if it has one on disk.
  const fileOf = (link) => (link ? publicFile(link.accountId, link.mnemonic, link.version) : null);

  // Publishes an island: `contents` (the island's file as saved) becomes the new version of the island's link, made if the
  // island has none yet. {accountId, creatorName, plotItemId, islandType, title, tagline, locale, contents, by}.
  function publish({ accountId, creatorName, plotItemId, islandType, title, tagline = "", locale = "", youtubeVideoId = "", introduction = "", descriptionTags = [], contents, by = "player" }) {
    if (!Buffer.isBuffer(contents) || !contents.length) throw new Error("The island has no save to publish yet");
    const now = new Date().toISOString();
    const existing = plotItemId ? ofIsland(accountId, plotItemId) : null;
    const link = existing ?? { mnemonic: newMnemonic(), accountId, plotItemId: plotItemId ?? null, version: 0, created: now, active: true };
    link.version += 1;
    Object.assign(link, {
      creatorName: clean(creatorName, 64), islandType: clean(islandType, 128), title: clean(title, maxTitle) || "Untitled island",
      tagline: clean(tagline, maxTagline), locale: clean(locale, maxLocale), published: now, publishedBy: by, size: contents.length
    });
    // A republish keeps the admin's picture; the video is the one published with.
    link.youtubeVideoId = youtubeVideoIdOf(youtubeVideoId) || undefined;
    link.introduction = clean(introduction, maxIntroduction) || undefined;
    link.descriptionTags = descriptionTags.length ? [...descriptionTags] : undefined;
    const target = fileOf(link);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(`${target}.tmp`, contents);
    replaceFile(`${target}.tmp`, target);
    load().links[link.mnemonic] = link;
    save();
    log("Creative", `${accountId}'s island ${plotItemId ?? "(admin copy)"} published as ${link.mnemonic} version ${link.version} ("${link.title}", by ${by})`);
    return link;
  }

  // The versions of a link still on disk, oldest first.
  const versionsOf = (link) => {
    if (!link) return [];
    const versions = [];
    for (let version = 1; version <= link.version; version++) if (fs.existsSync(publicFile(link.accountId, link.mnemonic, version))) versions.push(version);
    return versions;
  };
  // The version a code answers (see linkJson): a requested one that is on disk, else the owner's active version while its
  // file is there, else the newest.
  function servedVersion(link, requested = null) {
    if (!link) return null;
    const asked = Number.parseInt(requested, 10);
    if (Number.isInteger(asked) && asked >= 1 && asked <= link.version && fs.existsSync(publicFile(link.accountId, link.mnemonic, asked))) return asked;
    const active = link.activeVersion;
    if (Number.isInteger(active) && active >= 1 && active <= link.version && fs.existsSync(publicFile(link.accountId, link.mnemonic, active))) return active;
    return link.version;
  }
  // The owner's lock (Update v10.10: "The owner of a published code can lock their island code so players only access the
  // specified version by default", on Epic's website): `version` a version on disk, or null for the newest. Returns the
  // link, or null when the version isn't one of it.
  function setActiveVersion(mnemonic, version) {
    const link = get(mnemonic);
    if (!link) return null;
    if (version !== null && !versionsOf(link).includes(version)) return null;
    if (version === null) delete link.activeVersion;
    else link.activeVersion = version;
    link.updated = new Date().toISOString();
    save();
    log("Creative", `Island ${link.mnemonic} ${version === null ? "serves its newest version" : `is locked to version ${version}`}`);
    return link;
  }

  // {title?, tagline?, active?, imageUrl?, youtubeVideoId?}: an admin's (or the author's UpdateLink) change to a link. imageUrl
  // is checked by the caller ("" removes it).
  function update(mnemonic, changes) {
    const link = get(mnemonic);
    if (!link) return null;
    if (changes.title !== undefined) link.title = clean(changes.title, maxTitle) || link.title;
    if (changes.tagline !== undefined) link.tagline = clean(changes.tagline, maxTagline);
    if (changes.active !== undefined) link.active = changes.active === true;
    if (changes.imageUrl !== undefined) link.imageUrl = String(changes.imageUrl ?? "") || undefined;
    if (changes.youtubeVideoId !== undefined) link.youtubeVideoId = youtubeVideoIdOf(changes.youtubeVideoId) || undefined;
    link.updated = new Date().toISOString();
    save();
    return link;
  }

  // The week's suggested islands: up to maxFeatured active links picked at random as each period of the schedule starts (the
  // admin panel's refresh day and hour, UTC: Friday to Friday by default). The first is the suggested island, which the
  // island code screen lists first; with no featured codes of the admin's, the featured rifts load all of them. An island
  // switched off or unpublished during the week is replaced, and one published while fewer than maxFeatured are picked joins.
  const isActive = (code) => Boolean(load().links[code] && load().links[code].active !== false);
  function suggested(now = new Date()) {
    const suggestion = load().suggestion;
    const { schedule } = suggestion;
    const start = suggestionPeriodStart(now, schedule);
    const next = new Date(start.getTime() + 7 * 86_400_000);
    const active = list().filter((link) => link.active !== false).map((link) => link.mnemonic);
    const samePeriod = suggestion.periodStart === start.toISOString();
    let picks = samePeriod && Array.isArray(suggestion.picks) ? suggestion.picks.filter(isActive).slice(0, maxFeatured) : [];
    const wanted = Math.min(maxFeatured, active.length);
    if (picks.length < wanted) {
      // Last week's suggested island leads again only when nothing else is published.
      const previous = samePeriod ? null : suggestion.picks?.[0];
      const pool = shuffled(active.filter((code) => !picks.includes(code)));
      pool.sort((a, b) => Number(a === previous) - Number(b === previous));
      picks = [...picks, ...pool.slice(0, wanted - picks.length)];
    }
    if (!samePeriod || JSON.stringify(picks) !== JSON.stringify(suggestion.picks ?? [])) {
      Object.assign(suggestion, { periodStart: start.toISOString(), picks });
      save();
      if (!samePeriod || picks[0] !== undefined) log("Creative", `Suggested islands until ${next.toISOString()}: ${picks.join(", ") || "none (nothing published)"}`);
    }
    return { schedule: { ...schedule }, periodStart: start.toISOString(), nextRefresh: next.toISOString(), picks: [...picks], suggested: picks[0] ?? null };
  }
  // {weekday, hour}: when the suggested islands change (UTC). A new schedule starts a new pick at once.
  function setSuggestionSchedule(schedule) {
    const suggestion = load().suggestion;
    suggestion.schedule = sanitizeSchedule(schedule);
    suggestion.periodStart = null;
    save();
    log("Creative", `Suggested islands change every ${weekdays[suggestion.schedule.weekday]} at ${String(suggestion.schedule.hour).padStart(2, "0")}:00 UTC`);
    return suggested();
  }
  // The admin's "Pick again": new suggested islands for the rest of this period.
  function repickSuggested() {
    load().suggestion.periodStart = null;
    return suggested();
  }

  // The hub's featured codes, in rift order, as the admin panel set them; and the ones that are active links now (the
  // week's suggested islands when none of the admin's is).
  const featured = () => [...load().featured];
  const featuredUnused = () => [...load().featuredUnused];
  function activeFeatured() {
    const chosen = load().featured.filter(isActive);
    return chosen.length ? chosen : suggested().picks;
  }
  function setFeatured(list) {
    load().featured = sanitizeFeatured(list) ?? [];
    load().featuredUnused = load().featuredUnused.filter((code) => !load().featured.includes(code));
    save();
    log("Creative", `Featured islands: ${load().featured.join(", ") || "none (the build's own)"}`);
    return featured();
  }

  // Unpublishes: the link and every version's file go.
  function remove(mnemonic) {
    const link = get(mnemonic);
    if (!link) return false;
    delete load().links[link.mnemonic];
    load().featured = load().featured.filter((code) => code !== link.mnemonic);
    load().featuredUnused = load().featuredUnused.filter((code) => code !== link.mnemonic);
    save();
    fs.rmSync(path.join(dataDir, "creative", "public", link.accountId, link.mnemonic), { recursive: true, force: true });
    log("Creative", `Island ${link.mnemonic} ("${link.title}") unpublished`);
    return true;
  }

  return { get, list, byAuthor, ofIsland, fileOf, publish, update, remove, publicFile, featured, featuredUnused, activeFeatured, setFeatured, suggested,
    setSuggestionSchedule, repickSuggested, versionsOf, servedVersion, setActiveVersion };
}

// The suggested islands' schedule: the weekday (0 Sunday to 6 Saturday) and hour (UTC) each week's pick starts.
export const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const defaultSuggestionSchedule = { weekday: 5, hour: 0 };
export function sanitizeSchedule(schedule) {
  const weekday = Number(schedule?.weekday);
  const hour = Number(schedule?.hour ?? 0);
  return {
    weekday: Number.isInteger(weekday) && weekday >= 0 && weekday <= 6 ? weekday : defaultSuggestionSchedule.weekday,
    hour: Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : defaultSuggestionSchedule.hour
  };
}
// When the period holding `now` began: the last of the schedule's weekday and hour at or before it.
export function suggestionPeriodStart(now, schedule) {
  const { weekday, hour } = sanitizeSchedule(schedule);
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), hour));
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() - weekday + 7) % 7));
  if (start > now) start.setUTCDate(start.getUTCDate() - 7);
  return start;
}
function shuffled(items) {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const other = crypto.randomInt(0, index + 1);
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy;
}

// A link as the links service answers it (the fields 7.10's serializer reads, with the rest of Epic's link answer), at
// `version` (default its newest). 10.10's QueryLinkByMnemonic asks /api/`namespace/mnemonic/`mnemonic?v=%d for a version
// ("Querying link Mnemonic=%s Version=%d", a code typed as "<code>?v=<n>", "%s?v=%d"), else the link's active one.
// imageUrl turns a stored picture into the address the game downloads (links.js: an upload under this backend's address).
export function linkJson(link, version = link.version, imageUrl = (value) => value) {
  const image = imageUrl(linkImageOf(link));
  return {
    namespace: linksNamespace,
    accountId: link.accountId,
    creatorName: link.creatorName,
    mnemonic: link.mnemonic,
    linkType: islandLinkType,
    metadata: {
      title: link.title,
      tagline: link.tagline ?? "",
      locale: link.locale || "en",
      islandType: link.islandType,
      ...(link.supportCode !== undefined ? { supportCode: link.supportCode } : {}),
      _filePath: publicIslandPath(link.accountId, link.mnemonic, version),
      // The island's matchmaking (FCreativeLoadedLinkData::MatchmakingSettings): a Matchmaking Portal checks the party
      // against it before queueing by link code, and a link without it reads as room for nobody ("party too large for
      // the island" for a solo party, seen live 2026-12-16 on 12.30). Islands published before the Max Players island
      // setting (14.40) carry no count, so Creative's usual limits stand in: 1 to 16 players, one team.
      // 🟡 The defaults are Core's choice where Epic's answer for such an island isn't recorded.
      matchmaking: {
        override_Playlist: "Playlist_Creative_Map_16",
        mmsType: "keep_full",
        mmsPrivacy: "Public",
        minimumNumberOfPlayers: 1,
        maximumNumberOfPlayers: 16,
        playerCount: 16,
        numberOfTeams: 1,
        playersPerTeam: 16,
        bAllowJoinInProgress: false,
        joinInProgressType: "Spectate",
        joinInProgressTeam: 255
      },
      // The island's Description tab (SetCreativePlotMetadata), which the server shows in the rift (FCreativeLoadedLinkData::
      // IslandIntroduction, CoreV2 FCreativeLoadedLinkData::SetFromLink).
      ...(link.introduction ? { introduction: link.introduction } : {}),
      ...(image ? { image_url: image } : {}),
      ...(link.youtubeVideoId ? { youtube_video_id: link.youtubeVideoId } : {})
    },
    version,
    active: link.active !== false,
    disabled: link.active === false,
    created: link.created,
    published: link.published,
    // The island's tags, beside the metadata (15.21's parser 0x12A3F20).
    descriptionTags: link.descriptionTags ?? [],
    moderationStatus: "Approved"
  };
}

// The hub's featured islands: the admin panel's codes, at most maxFeatured (Update v7.01: "Four featured island Rifts"),
// in rift order (the first is the hotfix's CuratedLinkCodes[0]). A code that isn't an active link is left out of the hotfix.
export function sanitizeFeatured(list, max = maxFeatured) {
  if (!Array.isArray(list)) return undefined;
  const codes = [];
  for (const entry of list) {
    const code = normalizeMnemonic(entry);
    if (code && !codes.includes(code) && codes.length < max) codes.push(code);
  }
  return codes;
}

// The FortRuntimeOptions lines of the hotfix (services/fortnite/cloudstorage.js) for 7.10 (CL-4667333) and later, whose
// UFortRuntimeOptions has the Creative island switches (7.10's SDK; 7.00's has none of them):
// - CuratedLinkCodes: the hub's featured islands. Each featured rift's island space has a UFortLevelSaveComponent whose
//   LinkCodeNumberToAutoLoad (+0x234) picks its code from this array as it begins play (7.10 0xF5E610, the component's
//   BeginPlay: index in range, its mnemonic load 0xF7EF90; else, with bAutoLoadFromRestrictedPlotDefinition, the build's
//   own featured island, BeginRestrictedPlotLoad 0xF5E7B0). The server asks the links service for the code and loads its
//   island (0xF82EC0, 0xF7DF50), and the rift shows its title, tagline and creator. So the admin panel's featured codes
//   that are still published go in, in order; with none, the week's suggested islands do (#488). The build's own featured
//   islands are title files Core doesn't have (FeaturedIsland1-4.island): their load fails, and a rift whose load failed
//   is never interactable (AFortAthenaCreativePortal's state update 0xBE3800 sets bIsCuratedPortal only for a loaded
//   island, and the rift's Blueprint, BGA_IslandPortal's BlueprintCanInteract, needs it or the player's own rift), so it
//   had no Enter Code. With nothing published the array is emptied. A server reads the array as it starts, so a change
//   reaches the servers started after it.
// - PublishingEnabledForWhitelistedAccounts (+0x5B0): the island menu's Publish Island row shows when it and the player's
//   AFortPlayerControllerAthena::bIsAllowedToPublish are set (UFortCreativePublishOptions, 0x308BA3B); from 10.40 the menu
//   shows Epic's Creative FAQ button instead while either isn't (10.40 +0x908, 11.00 +0x9B0; links.js). The gameserver
//   sets the second for an enabled Support-A-Creator creator or an account the admin lets publish (links.js
//   /core/api/creative/publishing).
// - bEnableIslandCheckpoints (+0x5F8): its Backup Island and Restore rows (0x308BA94).
// - bEnableIslandCodeEntryOnCuratedPortal (+0xE6): the featured rifts' Enter Code (Update v7.01: "Featured Island Rifts ...
//   also give access to 'Enter Code'"); a player's own rift keeps the build's setting.
// - PlaylistConditionalFlags (8.51 CL-6165369 +0x7A0, new in 8.51): the keys of a playlist's ConditionalAssetGroup it
//   brings. Creative's Playlist_PlaygroundV2 has Conditional_BR_Portal_Group: BR_Portals_Enabled streams the hub's five
//   Battle Royale rifts by the bus (PG_Island_GroupMaster_BR_Portals: Sunny Steps and the others, each skydiving onto
//   its part of the island), BR_Portals_Disabled their closed copy. With neither the pads stay empty
//   (PongooDev/CoreV2#654). Only Epic's hotfix set it; the gameserver streams the flag's levels.
// - PlaylistCuratedContent (10.40 CL-9380822 +0x980; the member is in 9.10 and later): each Creative island LTM's codes by
//   its PlaylistName (events/ltms.js creativeIslandLtms1040, Core-Backend #466). The playlist's island volume loads the
//   playlist's first code (Zone Wars' random queues a random one) as it begins play (10.40 0xffff800893DE5670), the link
//   answered here as any island code's. Only the codes the admin set that are still active links go in; the whole map is
//   written each time (a TMap's config value is imported whole), so a removed code leaves it. Only builds that have such
//   an LTM get the line, or, from 9.10 (the member's first build), one the admin turned on there: no build range gates a
//   playlist (owner, 2026-12-11).
export const creativeLinksBuild = 4667333;
const playlistCuratedContentBuild = 6573057;
export const playlistConditionalFlagsBuild = 6165369;
// From 13.00 (CL-13649278) to 15.20 the build's own DefaultRuntimeOptions.ini has +PlaylistConditionalFlags=BR_No_Portals_Enabled:
// Epic had closed those rifts (the Creative map has no Battle Royale island under them), so the line stays the build's and the pads empty
// (PongooDev/CoreV2#1255: rifts that led nowhere).
export const noBattleRoyalePortalsBuild = 13649278;
const quoted = (text) => `"${text}"`;
// The play-only Creative playlist a Matchmaking Portal's published island is queued as (playlistlinks.js
// bucketForLinkCode). Epic's Playlist_Creative_MMS_* load BP_FortVolumeDirectMatch_MMS, whose level save component has
// bLoadMatchAssignedCode: it loads the island AssignMatch names (match.option.creative.islandCode, kept by the game
// mode's own OnGivenMatchAssignment; 14.20 CL-14354056 0x264B260, 0x25CF180), so any free server plays the ticket's
// island. The 16 player one is in every playlist list read from 12.60 to 14.10 and in 14.20's paks.
// 🟡 Which MMS playlist Epic gave a published island isn't recorded; this one has Map_16's teams (16 of 16).
export const portalMmsPlaylist = "Playlist_Creative_MMS_16_Player_No_MMS";
const portalMmsBuild = 13315662; // 12.60
// Before that, Map_16, whose volume loads the hotfix's code only, and the island the latest such ticket queued for
// (services/matchmaking/ticket.js). The island is kept here, not in the admin's settings: a player's ticket doesn't
// rewrite the admin's creativeLtmIslands, and a restart forgets it. It goes first in the playlist's
// PlaylistCuratedContent. 🟡 A server reads its hotfix as it starts, so only one started after the ticket loads the
// island, and with two portals queued close together the later island is the one served.
export const portalDirectPlaylist = "Playlist_Creative_Map_16";
export const portalPlaylistOf = (build) => (Number(build) >= portalMmsBuild ? portalMmsPlaylist : portalDirectPlaylist);
export const isPortalPlaylist = (playlistName) =>
  [portalMmsPlaylist, portalDirectPlaylist].some((name) => name.toLowerCase() === String(playlistName ?? "").toLowerCase());
let portalIsland = null;
export function queuePortalIsland(code) {
  portalIsland = normalizeMnemonic(code) ?? null;
}
export const queuedPortalIsland = () => portalIsland;
export function playlistCuratedContent(build, islandLinks, settingsValue, portalCode = portalIsland) {
  const codesOf = (name) => {
    const codes = creativeLtmCodes(name, settingsValue);
    return name === portalDirectPlaylist && portalCode ? [portalCode, ...codes.filter((code) => code !== portalCode)] : codes;
  };
  const playlists = creativeIslandLtms.filter((ltm) => hasLtm(ltm.id, build)
    || (Number(build) >= playlistCuratedContentBuild && (ltmOn(ltm.id, build, settingsValue)
      || (ltm.playlistName === portalDirectPlaylist && Boolean(portalCode)))));
  if (!playlists.length) return [];
  const isActive = (code) => {
    const link = islandLinks?.get?.(code);
    return Boolean(link && link.active !== false && fs.existsSync(islandLinks.fileOf(link)));
  };
  const entries = playlists.map((ltm) => [ltm.playlistName, codesOf(ltm.playlistName).filter(isActive)])
    .filter(([, codes]) => codes.length)
    .map(([name, codes]) => `(${quoted(name)},(CuratedLinkCodes=(${codes.map(quoted).join(",")})))`);
  return [`PlaylistCuratedContent=(${entries.join(",")})`];
}
// - PlaylistCuratedHub (10.40 CL-9380822 +0x9D8, 11.00 CL-9603448 +0xA80; the member is new in 10.40, 10.31's SDK
//   has none): the island a playlist's Creative hub loads, by PlaylistName (PongooDev/CoreV2#853). Epic's 10.40 and
//   Chapter 2 hubs loaded featured community hubs this way; the same map is the "featured-islands" calendar channel's
//   PlayistCuratedHub (FFortFeaturedIslandsState, 11.00 CL-9562734 0xffff8008D9E6C310 registers the channel), whose
//   server-side reader wasn't traced, so the hotfix carries it, as PlaylistCuratedContent above. The hub's
//   UFortLevelSaveComponent has bCuratedHub (+0x1F1); with no code for its playlist it keeps the build's own hub
//   (bAutoLoadFromRestrictedPlotDefinition: 11.00's S11_Hub_01). 🟡 So the line is written only while the admin panel's
//   featured hub (settings creativeFeaturedHub) is an active published island; empty, the build's hub loads as before.
export const playlistCuratedHubBuild = 9380822;
export const creativeHubPlaylists = ["Playlist_PlaygroundV2"];
export function featuredHubCode(settingsValue) {
  return normalizeMnemonic(settingsValue?.creativeFeaturedHub) ?? null;
}
export function playlistCuratedHub(build, islandLinks, settingsValue) {
  if (Number(build) < playlistCuratedHubBuild) return [];
  const code = featuredHubCode(settingsValue);
  const link = code ? islandLinks?.get?.(code) : null;
  if (!link || link.active === false || !fs.existsSync(islandLinks.fileOf(link))) return [];
  return [`PlaylistCuratedHub=(${creativeHubPlaylists.map((name) => `(${quoted(name)},${quoted(link.mnemonic)})`).join(",")})`];
}
// A Creative device's text option (13.40 CL-14113327 and later; 13.30 has none of this): the client has each change checked
// before it takes it (UFortEditableFilteredCountedTextBox, 14.40 CL-14550713 +0x58DC0D0). The constructor of the runtime
// options (0x2EE3760) turns three checks on:
// - WithToxicityService (+0xA48) asks the game server (ServerSanitizeString, 0x24576F0), which asks Epic's toxicity
//   service (toxicity-public-service, /toxicity/api/public/v1/filter/text);
// - WithPlatformSanitizer (+0xA49) asks the platform's online service;
// - WithChatSanitizer runs in the client, and stays on.
// Core has neither service, and a check nobody answers counts as failed ("Sanitization failed for String", Core-Backend
// #613). With both off the client answers at once (0x58CCA70: no check queued).
export const creativeTextChecksBuild = 14113327;
const creativeTextChecks = (build) => Number(build) >= creativeTextChecksBuild
  ? ["bEnableCreativeUserTextSanitizationWithToxicityService=false", "bEnableCreativeUserTextSanitizationWithPlatformSanitizer=false"] : [];
export function creativeRuntimeOptions(build, islandLinks, settingsValue = undefined) {
  if (Number(build) < creativeLinksBuild) return [];
  const featured = islandLinks?.activeFeatured?.() ?? [];
  const conditional = Number(build) >= playlistConditionalFlagsBuild && Number(build) < noBattleRoyalePortalsBuild ? ["!PlaylistConditionalFlags=ClearArray", "+PlaylistConditionalFlags=BR_Portals_Enabled"] : [];
  return ["PublishingEnabledForWhitelistedAccounts=true", "bEnableIslandCheckpoints=true", "bEnableIslandCodeEntryOnCuratedPortal=true",
    "!CuratedLinkCodes=ClearArray", ...featured.map((code) => `+CuratedLinkCodes=${code}`), ...conditional,
    ...playlistCuratedContent(build, islandLinks, settingsValue), ...playlistCuratedHub(build, islandLinks, settingsValue), ...creativeTextChecks(build)];
}
