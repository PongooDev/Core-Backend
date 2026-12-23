// 13.40's (CL-14113327) car radio, Party Royale's station (SrirachaRanch's StationID_000_PartyStage). The id is in the
// build's paks, and what Epic's CDN serves under it today is a later encoding: MPEG-DASH only, its samples encrypted.
// 13.40's Electra player reads HLS only (its exe has the EXT-X-* tags, and no .mpd, SegmentTemplate or ContentProtection),
// so the station fails to open. It is Party Royale's own station, so it plays what the main stage plays: the stream
// BP_Papaya_Screen_02 names as its default, which the CDN still has as plain HLS. The two streams are unrelated in the build;
// 🟡 what Epic had on the station in August 2020 isn't recorded. The other three stations have the same fault and no stage
// to follow: the radio gives up on them after MaximumRetries and goes on to the next station.
const partyRoyaleStation = "DGeVaWdcXtfpbAaP";
const partyRoyaleStage = "fTpbbVJbTHfGrFnH";
// seconds: the programme's length, the sum of its audio playlist's EXTINF, which its blurl doesn't say.
const programmes = [{ station: partyRoyaleStation, programme: partyRoyaleStage, seconds: 3281.565344, builds: ["14113327"] }];

// The programme a radio station's id stands for on this build, or null for the station's own (and for every other stream).
export function stationProgramme(vuid, changelist) {
  return programmes.find(({ station, builds }) => station === vuid && builds.includes(String(changelist))) ?? null;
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
