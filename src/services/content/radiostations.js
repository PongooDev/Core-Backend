import { checkMusicFile, isMusicFileName, partyRoyaleLoop, partyRoyaleVideoValue, videoAddress } from "./partyroyale.js";

// 13.40's (CL-14113327) car radio, Party Royale's station (SrirachaRanch's StationID_000_PartyStage). The id is in the
// build's paks, and what Epic's CDN serves under it today is a later encoding: MPEG-DASH only, its samples encrypted.
// 13.40's Electra player reads HLS only (its exe has the EXT-X-* tags, and no .mpd, SegmentTemplate or ContentProtection),
// so the station fails to open. It is Party Royale's own station, so it plays what the main stage plays: the stream
// BP_Papaya_Screen_02 names as its default, which the CDN still has as plain HLS. The two streams are unrelated in the build;
// 🟡 what Epic had on the station in August 2020 isn't recorded. A station that doesn't open is tried again and then
// left silent (MediaFailedToOpen 0x12B8070, MaximumRetries 3); only a player with licensed audio off hears the component's
// FallbackSource, Party Royale's station, in place of one whose blurl has ucp "a" (0x12B8920). 14.00 (CL-14211474), 14.10 (CL-14312695), 14.20 (CL-14354056), 14.30 (CL-14456520), 14.40 (CL-14550713), 14.50 (CL-14643651), 14.60 (CL-14786821) and 15.00 (CL-14835335) have the same four
// stations, and their player reads HLS only too.
// 14.10 and 14.20 ask for the blurl over https:// (14.10 0x26585A0; http:// up to 14.00), which the proxy only tunnels, so nothing
// here reached them (Core-Backend #587): CoreRedirect sends it as http:// (CoreV2 Redirect/HttpRedirect.cpp ProxiedStreamURL).
const partyRoyaleStation = "DGeVaWdcXtfpbAaP";
const partyRoyaleStage = "fTpbbVJbTHfGrFnH";
// seconds: the programme's length, the sum of its audio playlist's EXTINF, which its blurl doesn't say.
const programmes = [{ station: partyRoyaleStation, programme: partyRoyaleStage, seconds: 3281.565344, builds: ["14113327", "14211474", "14312695", "14354056", "14456520", "14550713", "14643651", "14786821", "14835335", "14937640", "15014719", "15070882", "15083856", "15341163", "15526472", "15685441", "15913292", "15987165", "16163563", "16218553"] }];

// Radio Yonder (StationID_001) and Power Play (StationID_003_Wave): the same fault, but the CDN still has the HLS playlists of
// their first encoding (December 2020, not encrypted) in the stations' own folders, though their blurls no longer name
// them. A setting (radioOlderStreams, on) has the station's blurl name them again. Beat Box (BXrDueZkosvNvxtx) has none left.
const olderStreams = [
  { station: "GEviYjIhzVVzJufW", master: "master_en_US.m3u8", builds: ["14113327", "14211474", "14312695", "14354056", "14456520", "14550713", "14643651", "14786821", "14835335", "14937640", "15014719", "15070882", "15083856", "15341163", "15526472", "15685441", "15913292", "15987165", "16163563", "16218553"] },
  { station: "PcQCHxHkBsmjSneR", master: "master_en_US.m3u8", builds: ["14113327", "14211474", "14312695", "14354056", "14456520", "14550713", "14643651", "14786821", "14835335", "14937640", "15014719", "15070882", "15083856", "15341163", "15526472", "15685441", "15913292", "15987165", "16163563", "16218553"] }
];

// 15.10 (CL-14937640, CL-15014719) no longer takes its stations from the build: UStreamingRadioPlayerComponent fills RadioStationList from the
// fortnite-game page (0xFC2AE0: radioStations.radioStationList.stations[], each an FAthenaRadioStation {Title, StationImage, ResourceID}), and
// without that section the list is its FallbackSource alone, Party Royale, so Next Station chose Party Royale again. 13.40 to 15.00 have no such
// reader. The section is Epic's own (the Wayback Machine's capture of the page of 12 December 2020), the four stations of the build's
// StationID_* items in their order; the pictures are on Epic's CDN (checked 2026-12-27).
const contentPageStationsBuild = 14937640;
const stationImage = (name) => `https://cdn2.unrealengine.com/s13-radio-${name}.png`;
const pageStations = [
  { resourceID: partyRoyaleStation, stationImage: stationImage("party-royale-256x256-256x256-41b6d427e012"), title: "Party Royale" },
  { resourceID: "GEviYjIhzVVzJufW", stationImage: stationImage("radio-yonder-256x256-256x256-f9a05292b87c"), title: "Radio Yonder" },
  { resourceID: "BXrDueZkosvNvxtx", stationImage: stationImage("beat-box-256x256-256x256-19277d48c502"), title: "Beat Box" },
  { resourceID: "PcQCHxHkBsmjSneR", stationImage: stationImage("power-play-256x256-256x256-2f3bacc8ecbf"), title: "Power Play" }
];
export function radioStationsFor(changelist) {
  if (!(Number(changelist) >= contentPageStationsBuild)) return null;
  return {
    _title: "radio-stations",
    radioStationList: { _type: "RadioStationList", stations: pageStations.map((station) => ({ ...station, _type: "RadioStationItem" })) },
    _noIndex: false,
    _activeDate: "2020-11-12T19:45:42.399Z",
    lastModified: "2020-12-10T18:36:33.286Z",
    _locale: "en-US"
  };
}

// The host's own music on a station (Core-Backend #606, the setting radioMusic): { <station's id>: a file of Party Royale's videos
// folder or an address, as the screens take them (partyroyale.js) }. A station that isn't there has Epic's own.
export const radioStations = pageStations.map(({ resourceID, title }) => ({ id: resourceID, name: title }));
const musicValue = (value) => {
  const text = typeof value === "string" ? value.trim() : "";
  return isMusicFileName(text) ? text : partyRoyaleVideoValue(text);
};

// The setting with value's stations changed, "" being Epic's own again; undefined when something in value isn't valid.
export function radioMusicValue(value, current = {}) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const wanted = Object.entries(value);
  if (!wanted.every(([id, music]) => radioStations.some((station) => station.id === id) && (music === "" || musicValue(music)))) return undefined;
  const changed = { ...current, ...Object.fromEntries(wanted.map(([id, music]) => [id, musicValue(music)])) };
  return Object.fromEntries(Object.entries(changed).filter(([, music]) => music));
}

// Saved settings: a station whose saved music isn't valid has Epic's own.
export const loadRadioMusic = (saved) => Object.assign({}, ...Object.entries(saved ?? {}).map(([id, music]) => radioMusicValue({ [id]: music }) ?? {}));

// { blurl } for a station with the host's music on a build with the radio, or null. A file's length is known, so every car hears the same
// moment of it, as of Epic's (stationBlurl below); an address's isn't, so it starts from its beginning in each car.
// ucp "a" is licensed audio, as Epic's music stations have it: a player who switched that off (a streamer) hears Party Royale's station
// instead (13.40 0x12B8920). That one is the fallback itself, so its music has none.
// 🟡 Read, not yet heard in a game: Epic's own stations are HLS, and an .mp4 is so far only seen playing on the screens.
export function radioMusicShow(vuid, changelists, settings = {}, dataDir = null, host = "") {
  const music = settings.radioMusic?.[vuid];
  if (!music || !changelists.some((changelist) => programmes[0].builds.includes(changelist))) return null;
  const seconds = isMusicFileName(music) ? partyRoyaleLoop(dataDir, music)?.seconds ?? checkMusicFile(dataDir, music).seconds : null;
  return { blurl: { ...(vuid === partyRoyaleStation ? {} : { ucp: "a" }), audioonly: true, partysync: Boolean(seconds), ...(seconds ? { duration: seconds } : {}),
    playlists: [{ type: "master", language: "en", url: videoAddress(music, host) }] } };
}

export const isRadioStation = (vuid) => [...programmes, ...olderStreams].some(({ station }) => station === vuid);

export function olderStream(vuid, changelists) {
  return olderStreams.find(({ station, builds }) => station === vuid && changelists.some((changelist) => builds.includes(changelist))) ?? null;
}

// The first variant playlist a master playlist names, or null (no master playlist).
export function firstVariant(master) {
  const lines = String(master).split(/\r?\n/);
  const stream = lines.findIndex((line) => line.startsWith("#EXT-X-STREAM-INF:"));
  return lines[0] === "#EXTM3U" && stream > 0 && lines[stream + 1] ? lines[stream + 1] : null;
}

// How long a media playlist is, in seconds, or null when it is none or its segments are encrypted.
export function playlistSeconds(playlist) {
  const text = String(playlist);
  if (!text.startsWith("#EXTM3U") || text.includes("#EXT-X-KEY:")) return null;
  const seconds = [...text.matchAll(/^#EXTINF:([\d.]+)/gm)].reduce((sum, [, length]) => sum + Number(length), 0);
  return seconds > 0 ? seconds : null;
}

// The programme a radio station's id stands for on one of these builds, or null for the station's own (and for every other stream).
export function stationProgramme(vuid, changelists) {
  return programmes.find(({ station, builds }) => station === vuid && changelists.some((changelist) => builds.includes(changelist))) ?? null;
}

// The programme's blurl as a radio station's. The radio opens it at its car's MediaStartTimeFromInit, seconds since 11:00
// UTC, and the media source follows that clock only with partysync (13.40 parser 0x2563520, +0x112): every car hears the
// same moment. The clock's hours are brought into the programme with the blurl's own duration (+0x114, read by
// UFortMediaPlayerCtrl::OpenSourceWithOptions 0x2A22540; SeekAndStart 0x2A1A4C0 takes the remainder only when it is above
// 0): without it the radio would start hours past the end. audioonly as on the stations' own blurls; the playlists are
// asked for with audioOnlyQuery.
export const audioOnlyQuery = "core=audioonly";
export function stationBlurl(blurl, seconds) {
  return { ...blurl, audioonly: true, partysync: true, duration: seconds,
    playlists: (blurl.playlists ?? []).map(({ data, ...playlist }) => ({ ...playlist, url: `${playlist.url}?${audioOnlyQuery}` })) };
}

// A master playlist's audio-only variant alone (a stage's has video ones beside it, up to 4 Mbit/s), as a station's own is.
// One without such a variant is left as it is.
export function audioOnlyMaster(text) {
  const kept = [];
  let variants = 0;
  const lines = text.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (line.startsWith("#EXT-X-STREAM-INF:")) {
      const audio = !/[:,]RESOLUTION=/.test(line);
      if (audio) {
        kept.push(line, lines[index + 1] ?? "");
        variants += 1;
      }
      index += 1;
    } else if (line && !line.startsWith("#EXT-X-EPICGAMES-CUSTOM:")) {
      kept.push(line);
    }
  }
  return variants > 0 ? `${kept.join("\n")}\n` : text;
}
