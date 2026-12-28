import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { imageHostOf } from "./imagehosts.js";
import { loopVideo } from "./videoloop.js";

// What plays on Party Royale's screens (PongooDev/CoreV2#1162). Each screen of its map (Apollo_Papaya, 12.50 to 15.00) asks
// for http://fortnite-vod.akamaized.net/<programme>/master.blurl whenever it opens (UFortStreamMediaSource keeps no copy),
// programme being the VideoUID_Default its Blueprint names (BP_Papaya_Screen_01/_02): the backend answers with what the admin
// panel chose (proxy.js forwardVideoRequests). A concert's id came from Epic's mesh root and is in no build, so the build's
// own shows are the two screens' programmes. The third screen of 13.40+ (BP_Papaya_Screen_03, the stage's sides) isn't
// offered: a client plays two streams at most, and the CDN no longer has its programme.
// A blurl's playlist may be any address. The client's Electra player reads HLS and, by an address ending in .mp4, MP4 files
// whose moov comes before their mdat (the same strings in the exes of 12.50 to 14.10), H.264 with AAC.
export const partyRoyaleScreens = [
  { id: "theatre", screenName: "Papaya1", name: "The Big Screen (theatre)", programme: "zVEuFPigBeWeAVTu" },
  { id: "stage", screenName: "Papaya2", name: "Main stage", programme: "fTpbbVJbTHfGrFnH" }
];
const firstBuild = 13137020; // 12.50
const lastBuild = 15014719; // 15.10
const firstSyncedBuild = 14312695; // 14.10
export const hasPartyRoyaleScreens = (changelist) => Number(changelist) >= firstBuild && Number(changelist) <= lastBuild;

export const defaultPartyRoyaleShows = Object.fromEntries(partyRoyaleScreens.map(({ id }) => [id, { show: id, video: "" }]));

// The host's own video: a file of this folder by its name, or an address only the players' games fetch.
export const videoDir = (dataDir) => (dataDir ? path.join(dataDir, "party-royale-videos") : null);
const maxVideoText = 1000;
const isAddress = (video) => /^https?:\/\//i.test(video);
const isFileName = (video) => /^[^\\/:*?"<>|\p{Cc}]{1,200}\.mp4$/iu.test(video) && !video.startsWith(".");

// A video as the settings keep it (an address as its URL's own spelling, which has no quotes, spaces or control characters),
// or null when it is no .mp4 name or address the game could play or this backend's proxy would pass on.
export function partyRoyaleVideoValue(value) {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text || text.length > maxVideoText) return null;
  if (!isAddress(text)) return isFileName(text) ? text : null;
  if (!URL.canParse(text)) return null;
  const url = new URL(text);
  // The player tells MP4 from HLS by the last path part, in small letters (14.10 0x18FD7E0).
  if (url.username || url.password || !imageHostOf(url.href) || !/\.(mp4|m3u8)$/.test(url.pathname)) return null;
  url.hash = "";
  return url.href.length <= maxVideoText ? url.href : null;
}

// { theatre, stage }: each { show, video }, show being a screen's id (that screen's programme) or "video". A screen left out
// keeps what it had in current; undefined when something in value isn't valid.
export function partyRoyaleShowsValue(value, current = defaultPartyRoyaleShows) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const shows = {};
  for (const { id } of partyRoyaleScreens) {
    const wanted = value[id];
    if (wanted === undefined) {
      shows[id] = current?.[id] ?? defaultPartyRoyaleShows[id];
      continue;
    }
    const video = partyRoyaleVideoValue(wanted?.video);
    if (wanted?.show === "video" ? !video : !partyRoyaleScreens.some((screen) => screen.id === wanted?.show)) return undefined;
    shows[id] = { show: wanted.show, video: wanted.show === "video" ? video : "" };
  }
  return shows;
}

// Saved settings: a screen whose saved choice isn't valid has its own programme.
export function loadPartyRoyaleShows(saved) {
  return Object.fromEntries(partyRoyaleScreens.map(({ id }) => [id, partyRoyaleShowsValue({ [id]: saved?.[id] ?? {} })?.[id] ?? defaultPartyRoyaleShows[id]]));
}

// Every video of the host's that a screen shows or an id of Creative's TV stands for (creativevideos.js).
const ownVideos = ({ partyRoyaleShows: shows, creativeVideos } = {}) => [
  ...partyRoyaleScreens.map(({ id }) => shows?.[id]).filter((show) => show?.show === "video" && show.video),
  ...(creativeVideos ?? [])
].map(({ video }) => video);

// The addresses the players' games fetch through the -httpproxy (imagehosts.js), each only while it is set.
export const partyRoyaleAddresses = (settings = {}) => ownVideos(settings).filter(isAddress);

// A file's address for the players: on the backend itself (host, "1.2.3.4:5595"), as the game's player uses no proxy (proxy.js
// forwardVideoRequests), and without the file's name, whose characters the game would have to take as they are.
const videoPath = "core-party-royale";
const fileKey = (name) => `${crypto.createHash("sha256").update(name).digest("hex").slice(0, 24)}.mp4`;
export const videoAddress = (video, host) => (isAddress(video) ? video : `http://${host}/${videoPath}/${fileKey(video)}`);

// The file set under this path: undefined for a path of the CDN's, null for one here that isn't set (or that
// is gone or damaged since), otherwise { name, root }. The path only picks among the names in the settings, and
// checkPartyRoyaleVideo takes a plain file straight in the folder alone.
export function partyRoyaleVideoFile(requestPath, settings = {}, dataDir = null) {
  const [, folder, key, ...rest] = String(requestPath).split("/");
  if (folder !== videoPath) return undefined;
  const name = rest.length > 0 ? null : ownVideos(settings).find((video) => !isAddress(video) && fileKey(video) === key);
  if (!name || checkPartyRoyaleVideo(dataDir, name).problem) return null;
  // Creative's TV plays it as it is.
  const onScreen = partyRoyaleScreens.some(({ id }) => settings.partyRoyaleShows?.[id]?.show === "video" && settings.partyRoyaleShows[id].video === name);
  return { name, root: videoDir(dataDir), loop: onScreen ? partyRoyaleLoop(dataDir, name) : null };
}

// What a screen's programme stands for on one of these builds: null for itself, { programme } for another screen's, or
// { blurl } for the host's own video.
export function partyRoyaleShow(vuid, changelists, settings = {}, dataDir = null, host = "") {
  const screen = partyRoyaleScreens.find(({ programme }) => programme === vuid);
  const builds = screen ? changelists.filter(hasPartyRoyaleScreens) : [];
  const chosen = builds.length > 0 ? settings.partyRoyaleShows?.[screen.id] : null;
  if (!chosen || chosen.show === screen.id) return null;
  if (chosen.show !== "video") return { programme: partyRoyaleScreens.find(({ id }) => id === chosen.show)?.programme ?? vuid };
  const file = isAddress(chosen.video) ? null : chosen.video;
  // From 14.10 the server says since when a screen has been playing (CoreV2's CorePapayaMeshRoot.cpp), and with partysync the player
  // starts there, the remainder of duration (SeekAndStart 0x2B2D110): everyone sees the same moment. An address's length
  // isn't known here, and the earlier builds' servers give a new time every half minute, so there it starts from its beginning.
  const seconds = file && builds.every((changelist) => Number(changelist) >= firstSyncedBuild) ? partyRoyaleLoop(dataDir, file)?.seconds ?? checkPartyRoyaleVideo(dataDir, file).seconds : null;
  return { blurl: { partysync: Boolean(seconds), ...(seconds ? { duration: seconds } : {}),
    playlists: [{ type: "master", language: "en", url: videoAddress(chosen.video, host) }] } };
}

// What each screen shows, for the calendar's revision answer: Core opens a screen again for everyone in the match when its
// value changes (CorePapayaMeshRoot.cpp HandleShows). Nothing for builds without the screens.
export function partyRoyaleRevisions(settings, changelist) {
  if (!hasPartyRoyaleScreens(changelist)) return {};
  return Object.fromEntries(partyRoyaleScreens.map(({ id, screenName }) => [screenName,
    crypto.createHash("sha1").update(JSON.stringify(settings?.partyRoyaleShows?.[id] ?? defaultPartyRoyaleShows[id])).digest("hex").slice(0, 12)]));
}

// The most of a file that is read into memory: its index, here only. The file itself is sent as a stream (proxy.js).
const maxMoovBytes = 32 * 1024 * 1024;
const remux = "Convert it with ffmpeg: ffmpeg -i in.mp4 -map 0:v:0 -map 0:a:0? -map_metadata -1 -map_chapters -1 -c:v libx264 -pix_fmt yuv420p -c:a aac -movflags +faststart out.mp4";

// Whether the game's player can open one of the folder's files, from its boxes alone: { seconds, problem } with problem null
// when it can. Kept until the file changes.
const checked = new Map();
export function checkPartyRoyaleVideo(dataDir, name) {
  const dir = videoDir(dataDir);
  if (!dir || !isFileName(String(name))) return { seconds: null, problem: "There is no such file in the videos folder" };
  const file = path.join(dir, name);
  let stat;
  try {
    // A link is no plain file, whatever it points to.
    stat = fs.lstatSync(file);
    if (path.dirname(fs.realpathSync.native(file)) !== fs.realpathSync.native(dir)) stat = null;
  } catch {
    stat = null;
  }
  if (!stat?.isFile()) return { seconds: null, problem: "There is no such file in the videos folder" };
  const stamp = `${stat.size} ${stat.mtimeMs}`;
  const known = checked.get(file);
  if (known?.stamp === stamp) return known.result;
  let result;
  try {
    result = readVideo(file, stat.size);
  } catch {
    result = { seconds: null, problem: "The file can't be read" };
  }
  checked.set(file, { stamp, result });
  return result;
}

// The video over and over (videoloop.js), or null for one that plays once. The last few are kept until their file changes.
const loops = new Map();
function partyRoyaleLoop(dataDir, name) {
  if (checkPartyRoyaleVideo(dataDir, name).problem) return null;
  const file = path.join(videoDir(dataDir), name);
  const { stamp } = checked.get(file);
  const known = loops.get(file);
  if (known?.stamp === stamp) return known.loop;
  const loop = loopVideo(file);
  loops.delete(file);
  loops.set(file, { stamp, loop });
  if (loops.size > 4) loops.delete(loops.keys().next().value);
  return loop;
}

function readVideo(file, size) {
  const refuse = (problem) => ({ seconds: null, problem: `${problem}. ${remux}` });
  const fd = fs.openSync(file, "r");
  try {
    const header = Buffer.alloc(16);
    let moov = null;
    let mdat = false;
    for (let at = 0, box = 0; at + 8 <= size && box < 64; box += 1) {
      const read = fs.readSync(fd, header, 0, 16, at);
      const type = header.toString("latin1", 4, 8);
      let length = header.readUInt32BE(0);
      if (length === 1 && read === 16) length = Number(header.readBigUInt64BE(8));
      if (length === 0 && type === "mdat") return refuse("The video doesn't say how long its data is, which the game can't read");
      if (length === 0) length = size - at;
      if (length < 8 || (box === 0 && type !== "ftyp")) return refuse("This is no MP4 file");
      if (type === "mdat") {
        mdat = true;
        if (moov && at + length > size) return refuse("The file isn't complete: its end is missing");
        break;
      }
      if (type === "moov") {
        if (length > maxMoovBytes || at + length > size) return refuse("The file's index is damaged or too large");
        moov = Buffer.alloc(length);
        fs.readSync(fd, moov, 0, length, at);
      }
      at += length;
    }
    if (!moov) return refuse("The video's index is at its end, where the game doesn't look for it");
    // The player reads on to the mdat; where the file ends before it, it gives up ("error 5", 14.60).
    if (!mdat) return refuse("The file isn't complete: it has an index but no video data");
    const children = new Map();
    for (let at = 8; at + 8 <= moov.length;) {
      const length = moov.readUInt32BE(at);
      children.set(moov.toString("latin1", at + 4, at + 8), at);
      if (length < 8) break;
      at += length;
    }
    if (children.has("mvex")) return refuse("The video is a fragmented MP4, which the game can't play");
    const codecs = [];
    for (let at = moov.indexOf("stsd", 0, "latin1"); at >= 0 && at + 20 <= moov.length; at = moov.indexOf("stsd", at + 4, "latin1")) {
      codecs.push(moov.toString("latin1", at + 16, at + 20));
    }
    if (!codecs.some((codec) => codec === "avc1" || codec === "avc3")) return refuse("The video isn't H.264");
    if (codecs.some((codec) => ["hvc1", "hev1", "av01", "vp09", "ac-3", "ec-3", "Opus", ".mp3", "fLaC"].includes(codec))) return refuse("The sound isn't AAC, or there is a second video the game can't play");
    // mvhd: version and flags, the created and modified times, the units a second, the length in them (64-bit times and
    // length in version 1).
    const mvhd = children.get("mvhd") ?? -1;
    const long = mvhd >= 0 && moov[mvhd + 8] === 1;
    const scale = mvhd >= 0 ? moov.readUInt32BE(mvhd + (long ? 28 : 20)) : 0;
    const units = mvhd >= 0 ? (long ? Number(moov.readBigUInt64BE(mvhd + 32)) : moov.readUInt32BE(mvhd + 24)) : 0;
    return { seconds: scale > 0 && units > 0 ? units / scale : null, problem: null };
  } finally {
    fs.closeSync(fd);
  }
}

// The videos folder's files for the admin panel, made when missing so the host has somewhere to put them.
export function partyRoyaleVideos(dataDir) {
  const dir = videoDir(dataDir);
  if (!dir) return [];
  try {
    fs.mkdirSync(dir, { recursive: true });
    return fs.readdirSync(dir).filter(isFileName).sort().slice(0, 200).map((name) => ({ name, ...checkPartyRoyaleVideo(dataDir, name) }));
  } catch {
    return [];
  }
}
