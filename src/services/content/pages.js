import { serveShowdownImage, showdownImagePath, showdownImagesFor, tournamentInformationFor } from "../../tournaments/showdown.js";
import { arenaTournamentInformation, hasArena } from "../../tournaments/arena.js";
import crypto from "node:crypto";
import express from "express";
import { inBuild } from "../../builds/context.js";
import { battleRoyaleSeasons, buildVersions, getBuild, releasedOn, versionOf } from "../../builds/detect.js";
import { activeEventFlags, halloween2019, lteBlackMonday, lteWinterfest, theEndEvent, theEndLeadUp } from "../../events/events.js";
import { fortnitemares2019FlagsNow } from "../../events/fortnitemares2019.js";
import { fortnitemares2020Served } from "../../events/midasrevenge.js";
import { snowdownServed } from "../../events/snowdown.js";
import { onBuild, season4Flag } from "../../events/season4flags.js";
import { blackMonday1031FlagsNow } from "../../events/seasonx.js";
import { winterfestFlagsNow } from "../../events/winterfest2019.js";
import { donutShopFirstBuild, donutShopOn, donutShopSeason, donutShopStage } from "../../events/donutshop.js";
import { shopSectionsFor } from "../../store/shopsections.js";
import { theEndBuild, theEndStates } from "../../events/theend.js";
import { athenaSeason } from "../../gamedata/athena.js";
import { subscriptionFor } from "./crew.js";
import { newsImageOrigin, newsImagePath, newsImageUrl, serveNewsImage } from "./images.js";
import { playlistImagePath, playlistImagesFor, playlistInformationFor, servePlaylistImage } from "./playlistimages.js";
import { radioStationsFor } from "./radiostations.js";
import { seasonNewsImagesFor, seasonNewsPath, serveSeasonNewsImage } from "./seasonnews.js";

// The EpicContentService page ([EpicContentService] in DefaultGame.ini), fetched before login. The CMS cache
// (CMSURLCache.cpp, sub_3620130) needs a JSON object, reads lastModified as an ISO 8601 date ("Invalid last modified
// date %s. Assuming new" otherwise) and precaches the _images_ array. Pages for UEpicCMSScreenBase screens would sit
// under their TileSetFieldName with a "layout", but no CMS screen is cooked into this build, so there are none.
//
// Battle Royale's lobby news box (1.7.2 AthenaNews, UFortAthenaNewsWidget::GetText 0x30E1870 → 0x2E2B3F0) reads
// battleRoyaleNews.news from this page: message {title, body}, and the bodies of the region_messages and
// platform_messages entries ({region | platform, message}) that match the player (Core-Backend #61). Without it the box
// was empty. The login screen's message box (the patch notes; 0x3021680) reads loginmessage.loginmessage.message
// {title, body}. The host can set either in config.json: "battleRoyaleNews" / "loginMessage": {"title": ..., "body": ...};
// "{version}" in either becomes the version of the build asking (its User-Agent's changelist), as the defaults show it
// (Core-Backend #68: 1.8 said 1.7.2).
// 1.9 (CL-3757339) reads the news box from an array instead (UCMSContext::GetLatestNews 0x2DF8480 → 0x2E147E0):
// battleRoyaleNews.news.messages[], each {title, body, image} (0x2DDAA80), then the region_messages and
// platform_messages entries' whole message the same way; it no longer reads news.message, so 1.9 showed an empty News
// tab (Core-Backend #117). UFortAthenaNewsWidget (0x2EC3D60 → 0x2ED5C20) shows the first three, collapsing an empty
// title or body and an image the CMS cache hasn't precached. Builds before 1.9 get news.message alone, as before; a
// build Core doesn't know that is newer than 1.9 gets the array.
// The message's image (Core-Backend #215) is the admin panel's "image": another site's picture URL, or an upload the
// backend serves itself (images.js), handed out on the address the client asked for this page on. It is listed in
// _images_ too, which the CMS cache keeps. Builds before 1.9 have no image in their news box and get none. 5.30 to 6.21
// show the same messages[] as news tiles, picture included (Core-Backend #343): 6.10 reads each with sub_2E49170 (title,
// body, image, adSpace, spotlight, subgame; its news reader is sub_2E4A670), and the tile (sub_2EB8270) hands a non-empty
// image to the CMS image cache, else shows its default picture (T_Athena_Tile_Matchmaking_Default, the one #343's 6.10
// News screen showed: no picture had been set). Where each build draws the picture, and at what size: images.js
// newsImageSizes. The login message and Save the World's survivalmessage read title and body alone (1.9: 0x3121F55,
// 0x2FE6908), so they have none.
// The mode select screen's descriptions next to Save the World and Battle Royale (0x3018C70 body, 0x301A360 title, both
// through 0x30184B0) read subgameselectdata.{saveTheWorld | battleRoyale}.message {title, body} (Core-Backend #63);
// saveTheWorldUnowned is for players without Save the World, whom Core doesn't have. The title is the short line in the
// tag beside the Save the World button (SubgameSelectScreen InitializeShortDescriptions: PVEDescriptionText from
// GetShortDescription(Campaign)), the body the longer description below. Save the World was discounted while 1.8 to
// 1.8.2 were live (October and November 2017), with a sale tag per build (saleTitles below; Core-Backend #93, #110);
// other builds keep "Co-op PvE".
// The tag's colour is cooked into the widget, not served: 1.8's PVEDescriptionBorder is a Border whose brush is the red
// M-NPVP-Notification material (designer text "On sale!"), but 1.8.1 (CL-3729133) re-cooked it as a CommonBorder on
// M-Gradient-Backing, the same blue strip as PVPDescriptionBorder, and doesn't ship M-NPVP-Notification at all. Its
// blueprint only sets the tag's text, so no field here can make 1.8.1's tag red (Core-Backend #103).
// 2.2 (CL-3841827) empties the Save the World tag for players who own Save the World, whatever this page says: its
// InitializeShortDescriptions still sets PVEDescriptionTextNormal to GetShortDescription(Campaign), then, when the
// FortGlobalUIContext's CanPlay(Campaign) is true, shows SwitcherStW's first slot and sets PVEDescriptionTextNormal to
// GetEmptyText. Only players without Save the World see the tag's text (or its sale slot). 2.1 (CL-3825894) and older
// have no such branch and show the text to everyone. Every Core account owns Save the World, so on 2.2 the tag is the
// empty strip its blueprint cooks (PVEDescriptionBorderNormal: M-Gradient-Backing, 32x6 padding), as Epic's 2.2 showed
// owners. Battle Royale's tag and the description below the buttons (GetFullDescription) are read as before.
export const defaultBattleRoyaleNews = {
  title: "Battle Royale - {version}",
  body: "Welcome to Battle Royale on Core! Join us at discord.gg/coreuni"
};

// Save the World's "New Updates" popup (the message of the day) read nothing on any build, so it showed its header and art
// with no text (Core-Backend #234): the page had no survivalmessage and no savetheworldnews. Every client from 1.x to 3.2
// reads survivalmessage.overrideablemessage.message {title, body} (3.2's strings: "survivalmessage", "overrideablemessage",
// "message", "title", "body"); 2.5 and later also name "savetheworldnews", which Epic serves as news.messages[], each
// {title, body, image, hidden}. Core serves both, from the host's "saveTheWorldNews": {"title": ..., "body": ...} or this.
export const defaultSaveTheWorldNews = {
  title: "Welcome to Save the World",
  body: "Welcome, Commander, to Save the World on Core! Find your squad: discord.gg/coreuni"
};

export const defaultLoginMessage = {
  title: "v{version}",
  body: "Welcome to Fortnite on Соrе! .gg/coreuni"
};

// Core's earlier default texts. A panel or a config.json can hold one of them, saved while it was the default, so an entry
// that is one of these (or today's), with no picture or tag of its own, reads as today's default and not as the host's.
const earlierBattleRoyaleNews = ["Battle Royale - {version}", "Battle Royale - 1.7.2"].map((title) => ({ title, body: "Welcome to Battle Royale on Core!" }));
const earlierSaveTheWorldNews = [{ title: "Welcome to Save the World", body: "Welcome, Commander, to Save the World on Core!" }];
const earlierLoginMessages = ["v{version}", "v1.7.2"].map((title) => ({ title, body: "Welcome to Fortnite on Core!" }));

// A field left out is the default's. In the lobby news a blank one is too; in the other two it is the host's own blank.
const isText = (value, defaults) => defaults.some((entry) => ["title", "body"].every((field) => (value?.[field] ?? entry[field]) === entry[field]));
export const isDefaultBattleRoyaleNews = (entry) => !entry?.image && !entry?.adspace
  && isText({ title: entry?.title || undefined, body: entry?.body || undefined }, [defaultBattleRoyaleNews, ...earlierBattleRoyaleNews]);
export const isDefaultLoginMessage = (message) => isText(message, [defaultLoginMessage, ...earlierLoginMessages]);
const isDefaultSaveTheWorldNews = (message) => isText(message, [defaultSaveTheWorldNews, ...earlierSaveTheWorldNews]);

const saveTheWorldSelect = { message: { title: "Co-op PvE", body: "Cooperative PvE storm-fighting adventure!" } };

export const defaultSubgameSelect = {
  saveTheWorld: {
    title: "Co-op PvE",
    body: "Cooperative PvE storm-fighting adventure!"
  },
  battleRoyale: {
    title: "100 Player PvP",
    body: "100 Player PvP Battle Royale.\n\nPvE progress does not affect Battle Royale."
  }
};

export const subgameSelectData = {
  saveTheWorld: saveTheWorldSelect,
  saveTheWorldUnowned: saveTheWorldSelect,
  battleRoyale: { message: { title: "100 Player PvP", body: "100 Player PvP Battle Royale.\n\nPvE progress does not affect Battle Royale." } }
};

// Each Fortnitemares build's own tags (Core-Backend #93, #110): 1.8's "ON SALE NOW - LIMITED TIME!", and 1.8.1's
// "40% OFF - LIMITED TIME!" with Battle Royale's "New PVP!" (the reporter's 1.8.1 footage), and 1.8.2's plain "Co-op PvE"
// (the sale over) with "New PVP!" (#111).
const saleTitles = {
  3724489: { saveTheWorld: "ON SALE NOW - LIMITED TIME!" },
  3729133: { saveTheWorld: "40% OFF - LIMITED TIME!", battleRoyale: "New PVP!" },
  3741772: { battleRoyale: "New PVP!" }
};

// The mode select screen's key art, the picture beside the buttons (Core-Backend #331). From 5.30 the screen takes it from
// this page: 5.30's, 5.40's and 6.00's SubgameSelectScreen have the event OnSubGameImageLoadedFromCMS (5.21's and older
// don't). On construct (6.00 CL-4395664 sub_3009350) the native screen asks for Battle Royale's and Save the World's
// pictures (sub_30043F0). It reads subgameselectdata.{battleRoyale | saveTheWorld}.message.image: sub_2FF8F10 names the
// key, adding "Unowned" for a player without Save the World, and sub_2FF8B80 reads the field. The CMS image cache then
// downloads the picture and hands it to OnSubGameImageLoadedFromCMS. The blueprint keeps it in SubGameCMSTexture, and
// SetCMSTextureToKeyArt sets it as the key art material's GameMode_BR or GameMode_STW. With no image the material keeps its
// cooked picture. 6.00 still cooks Season 5's (UI/Login/SubGameSelect/Textures/T_BR_Right_S5a: Drift and Ragnarok),
// because Epic gave Season 6's from the page. So 6.00's mode select showed Season 5's characters. 6.01 (CL-4424678) still
// cooks that picture, and its SubgameSelectScreen is 6.00's byte for byte, so it takes Season 6's from the page too. 6.02's
// (CL-4461277) picture and screen are 6.01's byte for byte.
// Epic's Season 6 picture is BR06_In-Game_Mode-Select (Calamity, DJ Yonder and Bonesy, the Battle Pass of 27 September
// 2018). It is still on Epic's CDN under fortnite-game/subgameselect/ (checked 2026-11-11: GET answers 200 with the
// 1920x1080 JPEG, and the hash in its name is the file's SHA-1). The only copy of Epic's page found (the Neon backend's)
// names it, on a mirror, for battleRoyale. That copy has a second BR06_In-Game_Mode-Select, with
// ...0966cb19586efe754abcb74e3e7caea764086ef8 (Shogun). Shogun reached the shop on 18 November 2018, so that picture is
// a later one of the season's, not 6.00's.
// A season's picture goes to the builds whose game data is that season's (AthenaSeason). Seasons 1 to 5 have none: their
// builds before 5.30 don't read the field, and 5.30 to 5.41 cook Season 5's own picture. Save the World keeps its cooked
// picture, as no Epic picture for it was found. 7.00 (CL-4629139, Season 7) still cooks Season 5's T_BR_Right_S5a for
// Battle Royale (and T_Creative_Right for this screen's new Creative button; the Battle Royale mode select's Creative tile is
// a playlist tile, playlistimages.js), and no Season 7 picture of Epic's page was found (no copy
// of the page between December 2018 and October 2019 survives, and every later copy's subgameselectdata image is empty or a
// Season 8 one; searched 2026-11-16), so Season 7 has none here either: 🟡 its mode select shows the cooked Season 5
// picture.
const subgameSelectCdn = "https://cdn2.unrealengine.com/Fortnite/fortnite-game/subgameselect";
export const subgameSelectImages = {
  6: { battleRoyale: `${subgameSelectCdn}/BR06_In-Game_Mode-Select-1920x1080-4c0975cfecd29167b1c2ddf5d916fafbdcaa0f6c.jpg` }
};

// The Battle Royale season of a build's game data (Cert's, season 1, for a request naming no build).
const seasonOfBuild = (changelist) => inBuild(changelist === undefined ? undefined : String(changelist),
  () => athenaSeason()?.seasonNumber ?? 1);

export const subgameSelectImagesFor = (changelist) => subgameSelectImages[seasonOfBuild(changelist)] ?? {};

// A build Core doesn't know shows its changelist ("CL-3807424", without the "v"), and a request naming none "Core".
function messageOf(configured, fallback, changelist) {
  const version = versionOf(changelist);
  const label = version ?? (/^\d+$/.test(changelist ?? "") ? `CL-${changelist}` : "Core");
  const text = (value) => String(value).replaceAll("v{version}", version ? `v${version}` : label).replaceAll("{version}", label);
  return { title: text(configured?.title ?? fallback.title), body: text(configured?.body ?? fallback.body) };
}

export function subgameSelectFor(changelist, configured = undefined) {
  const titles = saleTitles[Number(changelist)];
  const defaultStwTitle = titles?.saveTheWorld ?? saveTheWorldSelect.message.title;
  const defaultStwBody = saveTheWorldSelect.message.body;
  const defaultBrTitle = titles?.battleRoyale ?? subgameSelectData.battleRoyale.message.title;
  const defaultBrBody = subgameSelectData.battleRoyale.message.body;

  // A field left blank in the panel keeps the build's own text, so setting only a title doesn't empty the description.
  const filled = (text) => (text ? { title: text.title || undefined, body: text.body || undefined } : undefined);
  const stw = messageOf(filled(configured?.saveTheWorld), { title: defaultStwTitle, body: defaultStwBody }, changelist);
  const br = messageOf(filled(configured?.battleRoyale), { title: defaultBrTitle, body: defaultBrBody }, changelist);
  const images = subgameSelectImagesFor(changelist);
  if (images.battleRoyale) br.image = images.battleRoyale;

  return {
    saveTheWorld: { message: stw },
    saveTheWorldUnowned: { message: stw },
    battleRoyale: { message: br }
  };
}

// The first build that reads battleRoyaleNews.news.messages[] (Core-Backend #117).
export const newsMessagesBuild = 3757339;

const readsNewsMessages = (changelist) => /^\d+$/.test(changelist ?? "") && Number(changelist) >= newsMessagesBuild;

// 11.30 (CL-10708866) replaces the lobby's news tab with the message of the day screen, UFortAthenaMOTDWidget (FAthenaNewsEntry
// and the AthenaMOTD widgets are first in 11.30's SDK; 11.21's has neither, and 11.21's exe has no "motds"). It reads the same
// battleroyalenews section, from news.motds[] instead of messages[] (11.31 CL-10800459: UCMSContext::GetLatestNews(bMotd)
// 0x7FF6BCBB85C0 takes motds, region_motds and platform_motds when the widget asks with bMotd, else messages, region_messages
// and platform_messages; the section name is the static "battleroyalenews", 0x7FF6B8F58B50). Each entry goes through
// 0x7FF6BCBB5690: id, title, body, image, tileImage, adSpace, spotlight, playlistId, hidden, subgame, darkColorHex,
// lightColorHex, sortingPriority (100 when absent, 0x7FF6BCB8EC30), the offer, website and video fields, and entryType, a name
// of EAthenaNewsEntryType (Text, Item, RMTItem, Website, NavigateToTab; 11.31 adds SmallNews and STWUpsell). The screen is on
// by default: UFortRuntimeOptions' constructor (0x7FF6BABFC000) sets bShowMOTDNews, bShowMOTDInLobby and
// bMOTDSameNewsForCreative, so Creative's lobby reads this section too. The old news panel (0x7FF6BCC4C290) still reads
// messages[], so both are served. The page key "battleroyalenewsv2" is in no exe through 11.50 (11.21, 11.31, 11.40, 11.50
// checked; 11.50 keeps "battleroyalenews", motds, region_motds, platform_motds and the entry fields).
// Text entries, but for Core's own message on motdWebsiteBuilds: the panel's message is the one tile, its picture both the
// screen's image and the tile's tileImage. 🟡 Its id is Core's (Epic's were their CMS ids): it follows the message's text and
// picture, so an edited message is a new one.
// _type is the one Epic's later pages give these entries; the client doesn't read it.
export const motdNewsBuild = 10708866;

const readsMotds = (changelist) => /^\d+$/.test(changelist ?? "") && Number(changelist) >= motdNewsBuild;

// The builds whose code was read for the Website entry: the parser takes websiteURL and websiteButtonText (12.00 CL-11556442
// 0xFFFF8008933F5C70, 12.61 CL-13498980 0xFFFF80099DCFF6D0, 13.00 CL-13649278 0xFFFF8008CD8DDF60, 13.20 CL-13777676
// 0xFFFF800881963A40, 13.30 CL-13884634 0xFFFF80094CBFD730, 13.40 CL-14113327
// 0xFFFF80093E58CF10, 14.00 CL-14211474 0xFFFF80099E7CA940, 14.10 CL-14312695 0xFFFF80086629DD60, 14.20 CL-14354056 0xFFFF8009305991E0, 14.30 CL-14456520 0xFFFF8009911595D0, 14.40 CL-14550713 RVA 0x57EB949, 14.50 CL-14643651 RVA 0x596A11D, 14.60 CL-14786821 RVA 0x5978640), and the screen's button passes the URL to
// FPlatformProcess::LaunchURL, the PC's own browser (12.00 0xFFFF80089368A920, 12.61 0xFFFF80099DFC1EE0, 13.00
// 0xFFFF8008CDBA3020, 13.20 0xFFFF800881C4F620, 13.30 0xFFFF80094CEF8960, 13.40 0xFFFF80093E842510, 14.00 0xFFFF80099EA8F480). 15.00 CL-14835335 has both fields' names in its exe, and its screen is taken as 14.60's. Every other build keeps the Text entry: 11.31's
// parser reads both fields, but its button wasn't read.
export const motdWebsiteBuilds = new Set([11556442, 13498980, 13649278, 13777676, 13884634, 14113327, 14211474, 14312695, 14354056, 14456520, 14550713, 14643651, 14786821, 14835335, 14937640, 15014719, 15070882, 15083856, 15341163, 15526472, 15685441, 15913292, 15987165, 16163563, 16218553]);
const discordButton = { entryType: "Website", websiteURL: "https://discord.gg/coreuni", websiteButtonText: "Join Discord" };

function motdOf({ title, body, image, adspace }, screenImage = image) {
  const id = `CoreNews-${crypto.createHash("sha1").update(JSON.stringify([title, body, image, ...(adspace ? [adspace] : [])])).digest("hex").slice(0, 16)}`;
  return { entryType: "Text", id, title, body, image: screenImage, tileImage: image, ...(adspace ? { adspace } : {}), hidden: false, spotlight: false,
    sortingPriority: 100, _type: "CommonUI Simple Message MOTD" };
}

// The sections' later names, with the same contents. 14.10's exe (CL-14312695) has "battleroyalenewsv2" and "creativenewsv2" and no
// longer the names without v2, up to 15.10's (14.00's has only the old ones): GetLatestNews takes them from its static list
// (15.10 RVA 0x91BBE0, read at 0x5AA7CE3). 15.10's has "emergencynoticev2" instead of "emergencynotice", 15.00's still the old one
// (GetLatestEmergencyNotice, RVA 0x5AA74A0: news.region_messages, platform_messages and messages as before; 16.40's
// emergencynotices[] isn't in it). Both names are served, as Epic's one page had both.
// 🟡 The first build with "emergencynoticev2" is 15.10's first (CL-14937640), whose exe wasn't looked at.
const newsV2Build = 14312695;
const emergencyNoticeV2Build = 14937640;
const v2Section = (section, title, changelist, first) => (section && Number(changelist) >= first ? { [title]: { ...section, _title: title } } : {});

// The panel's news entries (Core-Backend #542): Epic's battleroyalenews had several messages, each with its own picture and
// an optional "adspace" tag ("NEW!", "EXCLUSIVE!": the tile's corner label; 6.10's reader sub_2E49170 and 11.31's
// 0x7FF6BCBB5690 read adSpace, FJsonObject keys match case-insensitively). Settings keep either the old single
// {title, body, image} or a list of {title, body, image, adspace}; both read as a list here.
export const maxNewsEntries = 10;
export function newsEntries(value) {
  const list = Array.isArray(value) ? value : (value && typeof value === "object" ? [value] : []);
  return list.filter((entry) => entry && typeof entry === "object").slice(0, maxNewsEntries).map((entry) => ({
    title: String(entry.title ?? ""), body: String(entry.body ?? ""), image: String(entry.image ?? ""), adspace: String(entry.adspace ?? "")
  })).filter(({ title, body, image }) => title || body || image);
}

// The End's news (10.40): Epic's page on the event's day (the Wayback Machine's capture of fortnite-game, 13 October 2019
// 19:11 UTC; battleroyalenews lastModified 2019-10-13T14:16:25.106Z) leads with "The End Is Near" ("Today.", the
// battleroyalenews/v10411 Tease3 picture; on Epic's CDN, checked 2026-12-01: 200, image/jpeg, 121,426 bytes, its SHA-1 the
// hash in its name). It is put first in 10.40's news while The End's lead-up has under a day left and while the event
// runs (events/theend.js). 🟡 The earlier teasers of the countdown's days aren't in a capture.
const theEndNews = { image: "https://cdn2.unrealengine.com/Fortnite/fortnite-game/battleroyalenews/v10411/Tease3-1024x512-d4735ddabecf6faf135e661c3e59747dbddb09dc.jpg",
  hidden: false, _type: "CommonUI Simple Message Base", title: "The End Is Near", body: "Today.", spotlight: false };
const dayMs = 24 * 60 * 60 * 1000;
export function theEndNewsFor(changelist, now = new Date()) {
  if (Number(changelist) !== theEndBuild) return null;
  const events = theEndStates(now, String(changelist))[0]?.events ?? [];
  const leadUp = events.find(({ eventType }) => eventType === theEndLeadUp);
  const near = leadUp && Date.parse(leadUp.activeUntil) - now.getTime() <= dayMs;
  return near || events.some(({ eventType }) => eventType === theEndEvent) ? theEndNews : null;
}

export function battleRoyaleNewsFor(news, changelist, imageOrigin = undefined, now = new Date()) {
  const own = battleRoyaleNewsOf(news, changelist, imageOrigin);
  const theEnd = theEndNewsFor(changelist, now);
  if (theEnd && own.news.messages) own.news.messages = [theEnd, ...own.news.messages];
  return own;
}

function battleRoyaleNewsOf(news, changelist, imageOrigin) {
  const own = battleRoyaleMessagesOf(news, changelist, imageOrigin);
  // Core's own news has the season's picture (seasonnews.js).
  const isDefault = Boolean(news) && newsEntries(news).every(isDefaultBattleRoyaleNews);
  const season = isDefault && readsNewsMessages(changelist) ? seasonNewsImagesFor(seasonOfBuild(changelist), changelist, imageOrigin) : null;
  if (season) own.news.messages = own.news.messages.map((message) => ({ ...message, image: season.tile }));
  if (!readsMotds(changelist)) return own;
  const button = isDefault && motdWebsiteBuilds.has(Number(changelist)) ? discordButton : {};
  return {
    news: { ...own.news, motds: own.news.messages.map((message) => ({ ...motdOf(message, season?.screen), ...button })), region_motds: [], platform_motds: [] },
    // 🟡 The section's own CMS fields as Epic's pages carry them (the client reads none of them here); the dates are 11.30's
    // release, as no copy of Epic's December 2019 page was found.
    _title: "battleroyalenews",
    _noIndex: false,
    _activeDate: "2019-12-10T08:00:00.000Z",
    lastModified: "2019-12-10T08:00:00.000Z",
    _locale: "en-US"
  };
}

function battleRoyaleMessagesOf(news, changelist, imageOrigin) {
  if (!news) {
    if (readsNewsMessages(changelist)) {
      return { news: { messages: [], region_messages: [], platform_messages: [] } };
    }
    return { news: { region_messages: [], platform_messages: [] } };
  }
  // A field left blank keeps Core's text, as the panel says, so a picture uploaded on its own (the panel saves it at once)
  // doesn't empty the tile's title and body: 6.10's tile (sub_2EB8270) collapses an empty title or body (#343).
  const entries = newsEntries(news);
  const messages = (entries.length ? entries : [{}]).map((entry) => ({
    ...messageOf(isDefaultBattleRoyaleNews(entry) ? undefined : { title: entry.title || undefined, body: entry.body || undefined },
      defaultBattleRoyaleNews, changelist),
    image: entry.image ?? "", adspace: entry.adspace ?? "" }));
  if (readsNewsMessages(changelist)) {
    return { news: { messages: messages.map(({ adspace, image, ...message }) => ({ ...message, image: newsImageUrl(image, imageOrigin),
      ...(adspace ? { adspace } : {}) })), region_messages: [], platform_messages: [] } };
  }
  // Before 1.9 the box reads one message, so the first entry.
  const { title, body } = messages[0];
  return { news: { message: { title, body }, region_messages: [], platform_messages: [] } };
}

export function saveTheWorldNewsFor(configured, changelist) {
  const message = messageOf(isDefaultSaveTheWorldNews(configured) ? undefined : configured, defaultSaveTheWorldNews, changelist);
  return {
    survivalmessage: {
      _title: "survivalmessage",
      overrideablemessage: { _type: "CommonUI Simple Message", message: { _type: "CommonUI Simple Message Base", ...message } },
      _activeDate: "2017-08-25T20:35:56.304Z",
      lastModified: "2026-10-27T16:30:00.000Z",
      _locale: "en-US",
      _templateName: "FortniteGameMOTD"
    },
    savetheworldnews: {
      _title: "SaveTheWorldNews",
      news: { _type: "Save The World News", messages: [{ _type: "CommonUI Simple Message Base", ...message, hidden: false, spotlight: false }] },
      alwaysShow: false,
      _activeDate: "2017-08-25T20:35:56.304Z",
      lastModified: "2026-10-27T16:30:00.000Z",
      _locale: "en-US",
      _templateName: "FortniteGameMOTD"
    }
  };
}

// The lobby's notice box, the yellow-headed warning above the PLAY button (Core-Backend #256): the page's emergencynotice
// section, news.messages[] of {hidden, title, body, spotlight}. Every build gets the same section, and every build Core
// supports that has the box reads it there (Core-Backend #343): 2.4.2's paks have the box (EmergencyNoticeWidget, a
// UEmergencyNoticeBase), and the exes checked from 2.5 to 6.21 (2.5, 3.0, 3.3, 3.5.2, 3.6, 4.0, 4.2, 4.4, 4.5, 5.0, 5.10,
// 5.21, 5.30, 5.40, 6.00, 6.02, 6.10, 6.20, 6.21) all name "emergencynotice" and none "emergencynoticev2" (the later
// emergencynotices[] shape; 8.30's exe doesn't have it either, 16.40's does). 1.1 to 2.2 have no notice box: the exes
// checked (1.1, 1.2, 1.7.2, 1.8, 1.9, 1.9.1, 1.10, 1.11, 2.2) have neither "emergencynotice" nor UEmergencyNoticeBase.
// 2.3 and 2.4 weren't checked.
// 6.10's GetLatestEmergencyNotice (sub_2E49F10) takes the first match of news.region_messages, then platform_messages
// ("Windows"), then messages[], each read as title, body, image, adSpace, spotlight and subgame ("stw", "br", else every
// mode; sub_2E49170). It reads no "hidden", and UEmergencyNoticeBase (sub_2EB2260) shows any message with a title and hides
// the box only when the title is empty. So a notice turned off is served as no message at all: kept with hidden: true, as
// it was, 6.10 went on showing it.
// Region-only notices (Core-Backend #541): Epic's section put them in news.region_messages, each {_type "CommonUI Simple
// Message Region", region, message} (its 2019 page: region "NA", "Squads Playlist Disabled in NAE Region"). The client
// picks them itself: 12.21's UCMSContext::GetLatestNews (0xFFFF800962232DE0 in the 13338 IDB) compares each entry's region
// with the Qos module's UQosRegionManager::GetRegionId (the player's matchmaking region: NA up to 2.5, NAE, NAW, EU, OCE, BR,
// ASIA, ME from 3.0; matchmaking/qos.js), case-insensitively, and takes the matches before platform_messages and messages;
// 6.10's GetLatestEmergencyNotice shows the first match the same way. So every region's notice is served to everyone, and
// a player in that region sees it instead of the notice for all.
export function emergencyNoticeFor(notice, changelist) {
  const enabled = notice?.enabled === true;
  const messageFor = (text) => ({ _type: "CommonUI Simple Message Base", ...messageOf(text, { title: "", body: "" }, changelist), hidden: false,
    spotlight: false });
  const message = enabled && (notice.title || notice.body) ? messageFor(notice) : undefined;
  const regionMessages = enabled ? lobbyNoticeRegions(notice.regionMessages).map(({ region, title, body }) => ({
    _type: "CommonUI Simple Message Region", region, message: messageFor({ title, body }) })) : [];
  return {
    _title: "emergencynotice",
    news: { _type: "Battle Royale News", messages: message ? [message] : [],
      ...(regionMessages.length ? { region_messages: regionMessages, platform_messages: [] } : {}) },
    _activeDate: "2017-08-25T20:35:56.304Z",
    lastModified: "2026-10-27T16:30:00.000Z",
    _locale: "en-US"
  };
}

// The notice's region entries as settings keep them: {region, title, body}, region a matchmaking region id.
export const maxNoticeRegions = 16;
export function lobbyNoticeRegions(value) {
  return (Array.isArray(value) ? value : []).filter((entry) => entry && typeof entry === "object")
    .map((entry) => ({ region: String(entry.region ?? "").trim().toUpperCase(), title: String(entry.title ?? ""), body: String(entry.body ?? "") }))
    .filter(({ region, title, body }) => /^[A-Z]{2,8}$/.test(region) && (title || body)).slice(0, maxNoticeRegions);
}

// The Creative lobby's news (Core-Backend #543): the page's creativenews section, Epic's Battle Royale News shape
// (news.messages[], each {image, hidden, _type, adspace, title, body, spotlight}; its 13 October 2019 page: _title
// "Creativenews", header "", style "None", _activeDate 2018-08-17T16:00:00.000Z). 12.21's GetLatestNews takes its section
// from a static list indexed by the subgame (0xFFFF80095DC7CA40: battleroyalenews, creativenews, savetheworldnews) and
// also reads the section's header, style (EAthenaNewsStyle) and alwaysShow; 11.30+ read motds[] for the message of the
// day, so those are served too. 7.10's and 9.00's exes have no "creativenews" (checked 2026-12-12), 12.21's has; 🟡 the
// first build that reads it wasn't found (no exe between 9.00 and 12.21 here), so it is served from Creative's first build
// (7.00) on, as Epic's one page was served to every client. On 11.30+ Creative's lobby shows battleroyalenews while
// UFortRuntimeOptions' bMOTDSameNewsForCreative is on (its constructor's default, pages.js above).
const creativeNewsBuild = 4629139;
export function creativeNewsFor(changelist, configured = undefined, imageOrigin = undefined) {
  if (!(Number(changelist) >= creativeNewsBuild)) return null;
  const messages = newsEntries(configured).map(({ title, body, image, adspace }) => ({
    image: newsImageUrl(image, imageOrigin), hidden: false, _type: "CommonUI Simple Message Base", ...(adspace ? { adspace } : {}),
    ...messageOf({ title, body }, { title: "", body: "" }, changelist), spotlight: false
  }));
  return {
    news: { _type: "Battle Royale News", messages, region_messages: [], platform_messages: [],
      ...(readsMotds(changelist) ? { motds: messages.map(motdOf), region_motds: [], platform_motds: [] } : {}) },
    _title: "Creativenews",
    header: "",
    style: "None",
    _noIndex: false,
    _activeDate: "2018-08-17T16:00:00.000Z",
    lastModified: "2019-10-12T23:19:32.493Z",
    _locale: "en-US"
  };
}

// 7.00's (CL-4629139) Creative hub's ads (PongooDev/CoreV2#471): UFortCreativeAdsView's list, which 0x2F89AB0 reads from the
// page's creativeads section, ad_info.ads[], each into FCreativeAdData {Header, Sub_Header, Description, Creator_Name,
// Island_Code, Ad_Type (EFortCreativeAdType: Default, Playset, Toy, Game, Island, Knob), Ad_Color_Preset
// (EFortCreativeAdColorPreset: Default, Emphasized, Common, Uncommon, Rare, Epic, Legendary), Image} (JSON to UStruct, its
// field names read case-insensitively). No copy of Epic's page from December 2018 to October 2019 survives (pages.js above),
// so Epic's ads aren't known: the section is served with none, or the host's (config.json "creativeAds": [{header,
// sub_header, description, creator_name, island_code, ad_type, ad_color_preset, image}]). No earlier build gets it.
const creativeAdsBuild = 4629139;
const adTypes = ["Default", "Playset", "Toy", "Game", "Island", "Knob"];
const adColorPresets = ["Default", "Emphasized", "Common", "Uncommon", "Rare", "Epic", "Legendary"];
const maxCreativeAds = 20;
const adText = (value, limit = 512) => (typeof value === "string" ? value.slice(0, limit) : "");
const enumName = (names, value) => names.find((name) => name.toLowerCase() === String(value ?? "").toLowerCase()) ?? names[0];
const creativeAdsOf = (configured) => (Array.isArray(configured) ? configured : []).filter((ad) => ad && typeof ad === "object")
  .slice(0, maxCreativeAds).map((ad) => ({
    header: adText(ad.header, 128),
    sub_header: adText(ad.sub_header, 128),
    description: adText(ad.description),
    creator_name: adText(ad.creator_name, 64),
    island_code: adText(ad.island_code, 32),
    ad_type: enumName(adTypes, ad.ad_type),
    ad_color_preset: enumName(adColorPresets, ad.ad_color_preset),
    image: adText(ad.image, 2048)
  }));
export function creativeAdsFor(changelist, configured = undefined) {
  if (Number(changelist) < creativeAdsBuild) return null;
  return {
    _title: "creative-ads",
    ad_info: { _type: "Creative Ad Info", ads: creativeAdsOf(configured) },
    _activeDate: "2018-12-06T00:00:00.000Z",
    lastModified: "2026-11-16T00:00:00.000Z",
    _locale: "en-US"
  };
}

// The Creative lobby's FEATURED CREATIONS panel (Core-Backend #453): FeaturedCreativeContent_C, on the native
// UFeaturedCreativeContent (first in the 7.40 SDK, CL-5046157; 7.00 to 7.30 have none, and 7.10's exe has no
// "creativefeatures"; 9.00's and 9.40's have it). Its setup (9.41 CL-7609292, RVA 0x37A4A30, via 0x380EF40) reads
// the page's creativefeatures section with the creativeads reader (0x3814E60: ad_info.ads[],
// each an FCreativeAdData), hands the ads and their image URLs to OnSetupAds (the panel's CMSImageSlideShow, IslandName,
// IslandCreator, IslandDetails); with no ad it calls no OnSetupAds (its vtable +0x248 with true instead). Epic's section (LawinServer's contentpages.json copy:
// "Creative Features", _activeDate 2019-03-27, Update v8.20's day, lastModified 2019-06-20) had no ads from 20 June 2019,
// two days after 9.30's release; its ads before that (8.20 to 9.21) are in no copy of Epic's page and no capture of its
// CDN found (searched 2026-11-30), so Epic's own features aren't known. Core serves the section as Epic's later page had
// it, with no ads, or the host's (config.json "creativeFeatures": [{header, sub_header, description, creator_name,
// island_code, ad_type, ad_color_preset, image}], as creativeAds; the admin panel's Creative page keeps them in settings
// "creativeFeatures", their pictures uploads on this backend's /content/api/news-images, handed out under imageOrigin like
// the news'). FString keys match case-insensitively, so Epic's "creativeFeatures" is the client's "creativefeatures".
const creativeFeaturesBuild = 5046157;
export function creativeFeaturesFor(changelist, configured = undefined, imageOrigin = undefined) {
  if (!(Number(changelist) >= creativeFeaturesBuild)) return null;
  return {
    _title: "Creative Features",
    ad_info: { _type: "Creative Ad Info", ads: creativeAdsOf(configured).map((ad) => ({ ...ad, image: newsImageUrl(ad.image, imageOrigin) })) },
    _activeDate: "2019-03-27T14:47:20.426Z",
    lastModified: "2019-06-20T22:06:24.590Z",
    _locale: "en-US"
  };
}

// Battle Royale's lobby background from 9.30 (CL-7095426): the content page's lobby section (FCmsJsonMessages.Lobby,
// FLobbySource {_title, _locale, BackgroundImage, Stage}, read case-insensitively; first in 9.30's SDK, as is
// AFortCmsLobbyDirector). The season's lobby flag puts Battle Royale's lobby in Maps/UI/Frontend_Lobby_Background
// (LobbyBG_Season9 for EventFlag.LobbySeason9 on 9.00 to 9.41, LobbyBG_Season10 for EventFlag.LobbySeason10 on 10.00 to
// 10.20: both AthenaLobbyBackgroundLevelName in 10.20's paks), whose CMSLobbyDirector takes its stage from this section.
// Its BeginPlay (10.10 RVA 0x3BAC660, vtable +0x300) copies Stage into PresetStageName, requests BackgroundImage only when
// it is set, else logs "Lobby Directory: Preset Stage Only" and broadcasts OnEnvironmentChanged(nullptr, PresetStageName).
// The level's switch on it (10.20's Frontend_Lobby_Background): "summer" is T_Background_Summer with
// M_FrontendBackplate_Master_Summer (the teal summer lobby), "worldcup" T_FWC_Lobby_1 with M_FrontendBackplate_Master_WorldCup,
// "seasonx" T_Lobby_SeasonX_BG with M_FrontendBackplate_Master_SeasonX; anything else (no section) the plain
// M_FrontendBackplate_Master1 blue triangle grid. Each preset carries its own texture, so no BackgroundImage is served.
// Epic's section (its October 2019 page, the Wayback Machine's capture of fortnitecontent-website-prod07): _activeDate
// 2019-05-31, lastModified 2019-07-31 with "seasonx", Season X's set the day before it began. Its earlier stages aren't in
// any capture; 🟡 Core serves "summer" on 9.30 and 9.40 (the summer of the 14 Days of Summer, 25 June 2019, Core-Backend
// #453's 9.30 screenshot) and "worldcup" on 9.41 (Update v9.41, 23 July 2019, the World Cup Finals' update: its World
// Cup Battle Bus; the Finals were 26 to 28 July). 9.30's to 9.41's paks weren't installed to check their own level's
// switch: 10.20's is the evidence. On 10.10+ the director reads the stage once at the first lobby load, a race with the
// content page, so a first login's blue grid there is the build's own.
const lobbyStages = [
  { first: 7095426, last: 7315705, stage: "summer", activeDate: "2019-05-31T21:24:39.892Z", lastModified: "2019-06-25T13:00:00.000Z" },
  { first: 7609292, last: 7609292, stage: "worldcup", activeDate: "2019-05-31T21:24:39.892Z", lastModified: "2019-07-23T13:00:00.000Z" },
  // 10.00 (CL-7658179 and CL-7704164), 10.10 (CL-7955722), 10.20 (CL-8456527).
  { first: 7658179, last: 8456527, stage: "seasonx", activeDate: "2019-08-01T13:00:00.000Z", lastModified: "2026-11-30T00:00:00.000Z" }
];
export function lobbyFor(changelist) {
  const cl = Number(changelist);
  const entry = lobbyStages.find(({ first, last }) => cl >= first && cl <= last);
  if (!entry) return null;
  return {
    stage: entry.stage,
    _title: "lobby",
    _noIndex: false,
    _activeDate: entry.activeDate,
    lastModified: entry.lastModified,
    _locale: "en-US"
  };
}

// 10.30 (CL-8569414) drops FCmsJsonMessages.Lobby (its SDK's FCmsJsonMessages is BattleRoyaleNews, TournamentInformation,
// KoreanCafe, SubGameInfo and CreativeAds) and AFortCmsLobbyDirector becomes ADynamicBackgroundDirector, whose
// DynamicBackgroundKey (EDynamicBackgroudKey: Lobby, Vault) picks its entry from the page's own dynamicbackgrounds section
// (UCMSContext 0x3A3E290: the page's "dynamicbackgrounds" object, re-read when its "lastModified" changes) as
// FDynamicBackgroundsSource {_title, _locale, lastModified, backgrounds: FDynamicBackgrounds {backgrounds: [FDynamicBackground
// {_title, _locale, key, backgroundimage, stage}]}}. On a change (0x3B3D910) the director logs "Dynamic Backgrounds Changed:
// Stage '%s' BackgroundImage '%s'" and broadcasts the stage, else "Couldn't find dynamic background for key". 10.30's
// Frontend_Lobby_Background (CMSLobbyDirector_3, key Lobby) switches on "summer", "worldcup", "seasonx" and "blackmonday" as
// 10.20's, and Frontend_BG_Main's (CMSLobbyDirector_2, key Vault) BP_Frontend_ShopBG shows its own backdrop only for
// "blackmonday". So Season X's "seasonx" is served for both keys, with no backgroundimage. 🟡 Epic's 10.30 page isn't in a
// capture; the vault entry's stage is Core's.
// 10.31 (CL-8723043) brings Fortnite X Batman, whose "blackmonday" both levels already switch on: 10.31's
// Frontend_Lobby_Background shows Gotham City's backplate for it and BP_Frontend_ShopBG its own shop backdrop. So while the
// Welcome to Gotham City Challenges' flag is served (EventFlag.LTE_BlackMonday, events/seasonx.js blackMonday1031) both
// keys are "blackmonday", with a lastModified of its own so the director re-reads the section; "seasonx" before and after.
// 🟡 Epic's days for the backgrounds aren't in a capture: they follow the challenges'.
// 10.40 (CL-9380822): Epic's own section is in the Wayback Machine's capture of fortnite-game (13 October 2019 19:11 UTC),
// lastModified 2019-09-25T20:03:58.956Z, Update v10.40's day: lobby "seasonx", and vault "default" with backgroundimage
// T_Background_Summer (cdn2's lobby folder; checked 2026-12-01: 200, image/png, 229,820 bytes, its SHA-1 the hash in its
// name). Epic changed the vault's stage that day and the blackmonday backgrounds were gone, so 10.40 is served that section
// as it was, whatever the Welcome to Gotham City Challenges' days.
const dynamicBackgroundBuilds = [
  { first: 8569414, stage: "seasonx", activeDate: "2019-08-01T13:00:00.000Z", lastModified: "2026-11-30T00:00:00.000Z" },
  { first: 9380822, stage: "seasonx", activeDate: "2019-08-21T15:59:59.342Z", lastModified: "2019-09-25T20:03:58.956Z",
    vault: { stage: "default", backgroundimage: "https://cdn2.unrealengine.com/Fortnite%2Ffortnite-game%2Flobby%2FT_Background_Summer-2048x1024-37957ac10d82d67eab41c7c87615102307fd9afa.png" } },
  // Chapter 2 (11.00, CL-9562734, on): the stage is "season<N>", N the build's Battle Royale season (its athena data's
  // seasonNumber). 11.00's Frontend_Lobby_Background adds "season11" to the switch (T_Background_LobbyDefault with
  // M_FrontendBackplate_Master1_Season11; FModel's decompile of 11.00's level) and 12.00's (CL-11556442) "season12"
  // (T_BP12_Lobby, the Agency lobby; bpdump of 12.00's level); 12.00's BP_Frontend_ShopBG has no season case, so the vault
  // shows its default backdrop. 🟡 Epic's sections aren't in a capture: activeDate is the season's first update's day,
  // and the vault gets the same stage.
  { first: 9562734, chapter2: true }
];
// Season 11's section as first served (Core's dates); a later season's activeDate and lastModified are its first update's day.
// Season 13's is Epic's (13.00, CL-13649278: the Wayback Machine's capture of pages/fortnite-game of 2020-07-15 has dynamicbackgrounds
// with "season13" for the lobby and the vault, _activeDate 2019-08-21T15:59:59.342Z, lastModified 2020-06-17T06:30:03.608Z, the
// launch day's; 13.00's Frontend_Lobby_Background has the season13 case).
const chapter2Served = { 11: { activeDate: "2019-10-15T08:00:00.000Z", lastModified: "2026-12-01T00:00:00.000Z" },
  13: { activeDate: "2019-08-21T15:59:59.342Z", lastModified: "2020-06-17T06:30:03.608Z" },
  // 15.00 (CL-14835335): the Wayback Machine's capture of Epic's page of 12 December 2020: "season15" for the lobby, "default" for the vault.
  15: { activeDate: "2019-08-21T15:59:59.342Z", lastModified: "2020-12-02T05:46:59.847Z", vault: { stage: "default" } },
  // 16.00 (CL-15685441): its Frontend_Lobby_Background has the season16 case, its shop's backdrop no case of the season. 🟡 The dates are the update's day.
  16: { activeDate: "2021-03-16T08:00:00.000Z", lastModified: "2021-03-16T08:00:00.000Z", vault: { stage: "default" } } };
const chapter2Backgrounds = (changelist) => {
  const season = seasonOfBuild(changelist);
  if (chapter2Served[season]) return { stage: `season${season}`, ...chapter2Served[season] };
  const firstVersion = battleRoyaleSeasons.find((entry) => entry.season === season)?.firstVersion;
  const firstRelease = Object.keys(buildVersions).filter((cl) => buildVersions[cl] === firstVersion).map(releasedOn)
    .filter((day) => day !== null).sort((a, b) => a - b)[0] ?? releasedOn(changelist) ?? Date.UTC(2019, 9, 15);
  const activeDate = new Date(firstRelease).toISOString();
  return { stage: `season${season}`, activeDate, lastModified: activeDate };
};
const blackMondayBackgrounds = { stage: "blackmonday", activeDate: "2019-09-21T00:00:00.000Z",
  lastModified: "2026-12-01T00:00:00.000Z" };
// 11.10 (CL-9901083): its Frontend_Lobby_Background and its shop's BP_Frontend_ShopBG add "fortnitemares"
// (M_FrontendBackplate_Master_FNMares, _Blur and _Shop), while Fortnitemares 2019 is on. 🟡 As 11.00's: no capture of those days.
const fortnitemares2019Backgrounds = { stage: "fortnitemares", activeDate: "2019-10-29T08:00:00.000Z", lastModified: "2026-12-04T00:00:00.000Z" };
// 11.31 (CL-10800459): Winterfest 2019's lobby, "winter19": Frontend_Lobby_Background's T_Background_Winter19 with
// M_FrontendBackplate_Master1_Winter, the falling snow and the event's blue UI colours, and BP_Frontend_ShopBG's
// M_FrontendBackplate_Master1_Winter_Shop (FModel's decompile of 11.50's level and shop actor, which still switch on it; 11.31's
// main pak isn't readable here). Served while the Lodge is (EventFlag.LTE_WinterFest, events/winterfest2019.js: its dates, the
// admin's times or its switch). 🟡 Epic's December 2019 section isn't in a capture read here: its activeDate is the event's start.
const winterfest2019Backgrounds = { stage: "winter19", activeDate: "2019-12-18T14:00:00.000Z", lastModified: "2026-12-07T00:00:00.000Z" };
// 14.40 (CL-14550713), 14.50 (CL-14643651) and 14.60 (CL-14786821): Fortnitemares 2020's lobby, "halloween2020" (Core-Backend #596): all three builds'
// Frontend_Lobby_Background shows T_Halloween_S14 for it (their bytecode), next to "season14". BP_Frontend_ShopBG has no case for it, so the
// shop keeps its default backdrop, as with "season14". Served while EventFlag.LTE_Fortnitemares_2020 is: on 14.40 by the event's dates or the
// admin's times (events/midasrevenge.js), on all by the Custom event mode's list. 14.50 came out as the event ended, so it and 14.60 have no dates of
// their own. 🟡 Epic's section of those days isn't in a capture held here: the vault's stage is Core's.
const fortnitemares2020Backgrounds = { stage: "halloween2020", activeDate: "2020-10-21T14:00:00.000Z", lastModified: "2026-12-26T00:00:00.000Z" };
// 15.10: Operation: Snowdown's (events/snowdown.js): Frontend_Lobby_Background shows T_BP15_Lobby_Xmas for "season15xmas", and BP_Frontend_ShopBG its
// winter backdrop and snowfall for "XmasStore2020" (their bytecode). 🟡 Epic's section of those days isn't in a capture read here.
const snowdownBackgrounds = { stage: "season15xmas", activeDate: "2020-12-18T14:00:00.000Z", lastModified: "2026-12-27T00:00:00.000Z", vault: { stage: "XmasStore2020" } };
// 12.30 to 12.41 (Core-Backend #572): Deadpool's shop takeover while the admin's switch is on (events/donutshop.js), the vault's
// stage alone; the lobby keeps the season's. Its own lastModified, so the director re-reads the section when it turns on or off.
const donutShopLastModified = "2026-12-15T00:00:00.000Z";
// Whether a build is served an event's flag now, as its challenges ask (profiles/athena.js settleEventSchedules): by the event's
// own schedule, or by the flag's switch or the Custom event mode's list (activeEventFlags), which the schedules leave out
// (CoreV2 #1197: with EventFlag.LTE_BlackMonday switched On the challenges ran and the lobby stayed "seasonx").
const flagServed = (flag, scheduled, changelist) => onBuild(season4Flag(flag), changelist)
  && [...scheduled, ...activeEventFlags(changelist)].some((name) => name.toLowerCase() === flag.toLowerCase());
export function dynamicBackgroundsFor(changelist, now = new Date()) {
  const cl = Number(changelist);
  const buildEntry = [...dynamicBackgroundBuilds].reverse().find(({ first }) => cl >= first);
  if (!buildEntry) return null;
  const seasonEntry = buildEntry.chapter2 ? chapter2Backgrounds(cl) : buildEntry;
  const entry = !seasonEntry.vault && flagServed(lteBlackMonday, blackMonday1031FlagsNow(now, String(cl)), String(cl))
    ? blackMondayBackgrounds : flagServed(halloween2019, fortnitemares2019FlagsNow(now, String(cl)), String(cl))
      ? fortnitemares2019Backgrounds : flagServed(lteWinterfest, Object.keys(winterfestFlagsNow(now, String(cl))), String(cl))
        ? winterfest2019Backgrounds : fortnitemares2020Served(String(cl), now) ? fortnitemares2020Backgrounds
          : snowdownServed(String(cl), now) ? snowdownBackgrounds : seasonEntry;
  const background = (key) => ({ stage: entry.stage, _type: "DynamicBackground", key });
  const donutShop = cl >= donutShopFirstBuild && seasonOfBuild(cl) === donutShopSeason && donutShopOn(undefined, cl, now);
  const vault = donutShop ? { stage: donutShopStage, _type: "DynamicBackground", key: "vault" }
    : entry.vault ? { ...(entry.vault.backgroundimage ? { backgroundimage: entry.vault.backgroundimage } : {}), stage: entry.vault.stage, _type: "DynamicBackground", key: "vault" }
      : background("vault");
  return {
    backgrounds: { backgrounds: [background("lobby"), vault], _type: "DynamicBackgroundList" },
    _title: "dynamicbackgrounds",
    _noIndex: false,
    _activeDate: entry.activeDate,
    lastModified: donutShop ? donutShopLastModified : entry.lastModified,
    _locale: "en-US"
  };
}

// (the Events tab's tournaments: tournaments/showdown.js tournamentInformationFor)
export function contentPage(news = defaultBattleRoyaleNews, loginMessage = defaultLoginMessage, changelist = undefined, subgameSelect = undefined,
  imageOrigin = undefined, saveTheWorldNews = undefined, lobbyNotice = undefined, playlistImages = undefined, creativeAds = undefined,
  creativeFeatures = undefined, creativeNews = undefined) {
  const creativenews = creativeNewsFor(changelist, creativeNews, imageOrigin);
  const creativeads = creativeAdsFor(changelist, creativeAds);
  const creativeFeaturesSection = creativeFeaturesFor(changelist, creativeFeatures, imageOrigin);
  const lobby = lobbyFor(changelist);
  const dynamicbackgrounds = dynamicBackgroundsFor(changelist);
  const subscription = subscriptionFor(changelist);
  const radioStations = radioStationsFor(changelist);
  const shopSections = shopSectionsFor(changelist);
  const battleRoyaleNews = battleRoyaleNewsFor(news, changelist, imageOrigin);
  // The mode select tiles (playlistimages.js): 4.0's to 5.30's playlistimages (Core-Backend #260, #319) and 5.40's
  // playlistinformation (#321), whose pictures the CMS cache keeps as the news one.
  const playlistimages = playlistImagesFor(changelist, playlistImages, imageOrigin);
  const playlistinformation = playlistInformationFor(changelist, playlistImages, imageOrigin);
  const subgameselectdata = subgameSelectFor(changelist, subgameSelect);
  // 6.10's tournaments: their texts, colours and pictures (Core-Backend #336), the pictures on this page's address.
  // Season 8's Arena events (Core-Backend #420) have entries of their own, after the admin's events'.
  const arenaEntries = hasArena(changelist) ? arenaTournamentInformation(changelist, imageOrigin) : [];
  const showdownInformation = tournamentInformationFor(changelist, new Date(), undefined, imageOrigin);
  const tournamentinformation = !arenaEntries.length ? showdownInformation : {
    ...(showdownInformation ?? { _title: "tournamentinformation", _noIndex: false, _activeDate: "2019-03-27T00:00:00.000Z",
      lastModified: "2026-11-24T00:00:00.000Z", _locale: "en-US" }),
    tournament_info: { _type: "Tournaments Info", tournaments: [...(showdownInformation?.tournament_info.tournaments ?? []), ...arenaEntries] }
  };
  const emergencynotice = emergencyNoticeFor(lobbyNotice, changelist);
  const page = {
    _title: "Fortnite Game",
    lastModified: "2026-10-27T16:30:00.000Z",
    _images_: [...new Set([...(battleRoyaleNews.news.messages ?? []).map((message) => message.image),
      ...(battleRoyaleNews.news.motds ?? []).map((motd) => motd.image),
      ...(creativenews?.news.messages ?? []).map((message) => message.image),
      ...(playlistimages?.playlistimages.images ?? []).map((entry) => entry.image),
      ...(playlistinformation?.playlist_info.playlists ?? []).map((entry) => entry.image),
      ...Object.values(subgameselectdata).map((entry) => entry.message.image),
      ...showdownImagesFor(changelist, new Date(), undefined, imageOrigin),
      ...arenaEntries.flatMap((entry) => [entry.poster_front_image, entry.poster_back_image, entry.playlist_tile_image]),
      ...(creativeads?.ad_info.ads ?? []).map((ad) => ad.image),
      ...(creativeFeaturesSection?.ad_info.ads ?? []).map((ad) => ad.image)].filter(Boolean))],
    battleRoyaleNews,
    ...v2Section(battleRoyaleNews, "battleroyalenewsv2", changelist, newsV2Build),
    subgameselectdata,
    emergencynotice,
    ...v2Section(emergencynotice, "emergencynoticev2", changelist, emergencyNoticeV2Build),
    ...saveTheWorldNewsFor(saveTheWorldNews, changelist),
    ...(playlistimages ? { playlistimages } : {}),
    ...(playlistinformation ? { playlistinformation } : {}),
    // 6.10's Events tab: its tournaments' texts (tournaments/showdown.js).
    ...(tournamentinformation ? { tournamentinformation } : {}),
    // The Creative lobby's news.
    ...(creativenews ? { creativenews } : {}),
    ...v2Section(creativenews, "creativenewsv2", changelist, newsV2Build),
    // 7.00's Creative hub's ads.
    ...(creativeads ? { creativeads } : {}),
    // 7.40's Creative lobby's featured creations.
    ...(creativeFeaturesSection ? { creativeFeatures: creativeFeaturesSection } : {}),
    // Season X's lobby background.
    ...(lobby ? { lobby } : {}),
    // 10.30's lobby and shop backgrounds.
    ...(dynamicbackgrounds ? { dynamicbackgrounds } : {}),
    // 15.00's Fortnite Crew.
    ...(subscription ? { subscription } : {}),
    // 15.10's car radio.
    ...(radioStations ? { radioStations } : {}),
    // 15.10's item shop.
    ...(shopSections ? { shopSections } : {})
  };
  if (loginMessage) {
    page.loginmessage = { loginmessage: { message: messageOf(isDefaultLoginMessage(loginMessage) ? undefined : loginMessage, defaultLoginMessage, changelist) } };
  }
  return page;
}

export function contentRoutes(context, config = {}) {
  const router = express.Router();
  router.get("/content/api/pages/fortnite-game", (req, res) => {
    context?.consoles?.see(req);
    const settings = context?.settings?.get?.() ?? {};
    const brNewsEnabled = (typeof settings.battleRoyaleNewsEnabled === "boolean")
      ? settings.battleRoyaleNewsEnabled
      : (typeof config.battleRoyaleNewsEnabled === "boolean"
        ? config.battleRoyaleNewsEnabled
        : (config.battleRoyaleNews !== false));
    const news = brNewsEnabled ? (settings.battleRoyaleNews ?? config.battleRoyaleNews ?? defaultBattleRoyaleNews) : null;
    const loginMessageEnabled = (typeof settings.loginMessageEnabled === "boolean")
      ? settings.loginMessageEnabled
      : (typeof config.loginMessageEnabled === "boolean"
        ? config.loginMessageEnabled
        : (config.loginMessage !== false));
    const loginMessage = loginMessageEnabled ? (settings.loginMessage ?? config.loginMessage ?? defaultLoginMessage) : null;
    const subgameSelect = settings.subgameSelect ?? config.subgameSelect;
    res.json(contentPage(news, loginMessage, getBuild(req), subgameSelect, newsImageOrigin(req), settings.saveTheWorldNews ?? config.saveTheWorldNews,
      settings.lobbyNotice ?? config.lobbyNotice, settings.playlistImages ?? config.playlistImages, config.creativeAds,
      settings.creativeFeatures ?? config.creativeFeatures, settings.creativeNews ?? config.creativeNews));
  });
  router.get(`${newsImagePath}/:name`, serveNewsImage(context?.dataDir ?? config.dataDir));
  // The tournaments' own pictures (tournaments/showdown.js showdownImageSlots, Core-Backend #336).
  router.get(`${showdownImagePath}/:name`, serveShowdownImage);
  // The mode select tiles (playlistimages.js, PongooDev/CoreV2#1017).
  router.get(`${playlistImagePath}/:name`, servePlaylistImage);
  router.get(`${seasonNewsPath}/:name`, serveSeasonNewsImage);

  return router;
}
