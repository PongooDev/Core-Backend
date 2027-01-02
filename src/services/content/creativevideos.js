import { partyRoyaleScreens, partyRoyaleVideoValue, videoAddress } from "./partyroyale.js";
import { isRadioStation } from "./radiostations.js";

// A host's own videos on Creative's TV device (PongooDev/CoreV2#1226). BP_Creative_TV_Stream's option "Custom Video ID"
// (Device_TVScreen_VideoID_UserKnob, a PlaylistUserOptionString with EntryCharLimit 16: any text, no flag or permission besides editing the island;
// the text box cuts a longer one to its first 16 characters, UFortEditableFilteredCountedTextBox::HandleTextChanged, 15.20 0x5BE8980)
// goes as it is into UFortStreamMediaSource's StreamID, and the client asks for
// http://fortnite-vod.akamaized.net/<id>/master.blurl (14.20 0x26BB0D0; https:// from 14.10, which CoreRedirect sends as http://).
// Epic hosted the videos of these ids itself. Here the admin panel's list says which id stands for which video; every
// other id, the TV's default stream among them, still goes to Epic's CDN. The list is empty until the host fills it.
// 12.41 (CoreV2 #1154) is the first build the option was seen on, 16.00 the last Core knows (the same knob in 15.21's paks).
const firstBuild = 12905909; // 12.41
const lastBuild = 16218553; // 16.40
const hasCustomVideoId = (changelist) => Number(changelist) >= firstBuild && Number(changelist) <= lastBuild;

export const maxCreativeVideos = 50;
// Letters and digits, as Epic's ids; capitals count, as in the request's path.
const isVideoId = (id) => typeof id === "string" && /^[A-Za-z0-9]{1,16}$/.test(id);
const isTaken = (id) => partyRoyaleScreens.some(({ programme }) => programme === id) || isRadioStation(id);

// Epic's videos whose id is longer than the option takes, on every host, whatever island: the TV asks for the first 16 characters. Ids alone; the videos
// stay on Epic's CDN. Two with the same beginning are both left out. The first four are players' (PongooDev/CoreV2#1226), the others Epic's content pages name
// (videoUID); each was there on 2026-12-30.
export const epicVideoIds = [
  "nVlEThTTKRNJGQdSXr", "onTKmMCXlcMVUuLkVO", "cYkcLnxmpgTPinOHHH", "KbenSdBSAVcxajRMEP",
  "EQgTsHSOVUyiYSBXXT", "LwftzrskCAwXgBKFzw", "eRjHgPkwSFByXTBEBm"
];
const tvIdOf = (id) => id.slice(0, 16);
export const longVideoIds = (ids) => new Map(ids.filter((id) => id.length > 16 && ids.every((other) => other === id || tvIdOf(other) !== tvIdOf(id))).map((id) => [tvIdOf(id), id]));
const epicLongIds = longVideoIds(epicVideoIds);

// The id of a video on Epic's CDN, from the id alone or a link to it (.../<id>/master.blurl, .m3u8 or .json), else null.
export function epicVideoId(text) {
  const [, linked] = /^(?:https?:\/\/)?fortnite-vod\.akamaized\.net\/([A-Za-z0-9]{1,64})(?:[/?#]|$)/.exec(String(text ?? "").trim()) ?? [];
  const id = linked ?? String(text ?? "").trim();
  return /^[A-Za-z0-9]{1,64}$/.test(id) ? id : null;
}

// What the admin panel fills in for it: the address, and the id for the TV unless Party Royale or the radio has it.
export const epicVideoEntry = (id) => ({ id, video: `https://fortnite-vod.akamaized.net/${id}/master.m3u8`, tvId: isTaken(tvIdOf(id)) ? null : tvIdOf(id) });

// [{ id, video }] as the settings keep it, video being a file of the videos folder or an address (partyroyale.js);
// undefined when an entry isn't valid, an id is there twice, or it is one of Party Royale's or the radio's, which have
// their own settings.
export function creativeVideosValue(value) {
  if (!Array.isArray(value) || value.length > maxCreativeVideos) return undefined;
  const videos = value.map((entry) => ({ id: entry?.id, video: partyRoyaleVideoValue(entry?.video) }));
  if (!videos.every(({ id, video }) => isVideoId(id) && !isTaken(id) && video)) return undefined;
  return new Set(videos.map(({ id }) => id)).size === videos.length ? videos : undefined;
}

// Why creativeVideosValue refuses a list, for the admin panel: the first entry that is wrong and what is wrong with it.
export function creativeVideosProblem(value) {
  if (!Array.isArray(value) || value.length > maxCreativeVideos) return `Creative's TV takes up to ${maxCreativeVideos} videos`;
  const ids = new Set();
  for (const entry of value) {
    const id = typeof entry?.id === "string" ? entry.id.slice(0, 40) : "";
    if (!isVideoId(entry?.id)) return `The ID "${id}" can't be used: an ID is 1 to 16 letters and digits, without spaces or other characters`;
    if (isTaken(id)) return `The ID "${id}" belongs to Party Royale's screens or the car radio: pick another one`;
    if (ids.has(id)) return `The ID "${id}" is there twice`;
    ids.add(id);
    if (!partyRoyaleVideoValue(entry.video)) {
      return `${id}: the video must be a file of the videos folder, or an http:// or https:// address on the internet that ends in .mp4 or .m3u8 (small letters). The page of a video site is no video file`;
    }
  }
  return null;
}

// { blurl } for an id of the list on a build with the option, { programme } for one that stands for a video of Epic's (its own blurl is passed on, as its
// playlists are only played that way, proxy.js blurlOverHttp), or null. No partysync: the device's own clock
// (CreativeStreamingManagerComponent Get Seek Time) brings every player to the same moment.
export function creativeVideoShow(vuid, changelists, settings = {}, host = "") {
  if (!changelists.some(hasCustomVideoId)) return null;
  const own = settings.creativeVideos?.find(({ id }) => id === vuid);
  const programme = own ? /^https?:/i.test(own.video) && epicVideoId(own.video) : epicLongIds.get(vuid);
  if (programme) return { programme };
  return own ? { blurl: { partysync: false, playlists: [{ type: "master", language: "en", url: videoAddress(own.video, host) }] } } : null;
}
