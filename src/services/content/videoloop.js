import fs from "node:fs";
import { Readable } from "node:stream";

// A host's own video on Party Royale's screens, played over and over (PongooDev/CoreV2#1162): a client's screen goes dark at the
// end of its video, and nothing opens it again. Best guess: Epic's mesh root looped the programmes between concerts. The game
// gets one MP4 whose index names the file's samples again and again and whose data is the file's as many times; the file itself
// is not touched, and nothing of the longer one is kept but its index.
const loopSeconds = 2 * 60 * 60;
// Its offsets are 32-bit, as the file's; an index of a 2 hour video is about 5 MB.
const maxLoopBytes = 0xf0000000;
const maxIndexBytes = 24 * 1024 * 1024;

function* boxesOf(buffer, from, to) {
  for (let at = from; at + 8 <= to;) {
    const length = buffer.readUInt32BE(at);
    if (length < 8 || at + length > to) throw new Error("a damaged box");
    yield { type: buffer.toString("latin1", at + 4, at + 8), body: buffer.subarray(at + 8, at + length) };
    at += length;
  }
}
const childrenOf = (body) => [...boxesOf(body, 0, body.length)];
const box = (type, ...parts) => {
  const body = Buffer.concat(parts);
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length + 8, 0);
  head.write(type, 4, "latin1");
  return Buffer.concat([head, body]);
};
const only = (boxes, type) => {
  const found = boxes.filter((one) => one.type === type);
  if (found.length !== 1) throw new Error(`${found.length} ${type} boxes`);
  return found[0].body;
};
// A table of count rows of columns 32-bit numbers, after version, flags and the count.
const readTable = (body, columns) => {
  const count = body.readUInt32BE(4);
  if (8 + count * columns * 4 > body.length) throw new Error("a table that is cut off");
  return Array.from({ length: count }, (_, row) => Array.from({ length: columns }, (__, column) => body.readUInt32BE(8 + (row * columns + column) * 4)));
};
const writeTable = (type, versionAndFlags, rows, columns) => {
  const body = Buffer.alloc(8 + rows.length * columns * 4);
  versionAndFlags.copy(body, 0, 0, 4);
  body.writeUInt32BE(rows.length, 4);
  let at = 8;
  for (const row of rows) for (const value of row) at = body.writeUInt32BE(value, at);
  return box(type, body);
};
const repeated = (rows, times, change = (row) => row) => {
  const all = [];
  for (let time = 0; time < times; time += 1) for (const row of rows) all.push(change(row, time));
  return all;
};
// mvhd and mdhd: the units a second and where the 32-bit length is. Version 1's 64-bit times aren't written by the usual tools.
const header32 = (body) => {
  if (body[0] !== 0) throw new Error("64-bit times");
  return { scale: body.readUInt32BE(12), units: body.readUInt32BE(16) };
};
const withUInt32 = (body, at, value) => {
  const copy = Buffer.from(body);
  copy.writeUInt32BE(value, at);
  return copy;
};

function readTrack(body) {
  const parts = childrenOf(body);
  const media = childrenOf(only(parts, "mdia"));
  const { scale } = header32(only(media, "mdhd"));
  const samples = childrenOf(only(childrenOf(only(media, "minf")), "stbl"));
  const times = readTable(only(samples, "stts"), 2);
  const units = times.reduce((sum, [count, delta]) => sum + count * delta, 0);
  if (!scale || !units) throw new Error("a track without a length");
  return { scale, times, units, seconds: units / scale };
}

// One track, its samples times over. Every round lasts as long as the file's longest track, so sound and picture stay together:
// the last sample of a shorter one is held.
function loopTrack(body, { round, times, movieScale, dataFrom, dataLength, shift }) {
  const track = readTrack(body);
  const roundEnd = (time) => Math.round((time + 1) * round * track.scale);
  const loopTable = ({ type, body: table }) => {
    if (type === "stts") {
      const rows = [];
      for (let time = 0, start = 0; time < times; start = roundEnd(time), time += 1) {
        rows.push(...track.times.map((row) => [...row]));
        const held = roundEnd(time) - start - track.units;
        const last = rows[rows.length - 1];
        if (held === 0) continue;
        if (last[1] + held < 0) throw new Error("a round that is too short");
        if (last[0] > 1) {
          last[0] -= 1;
          rows.push([1, last[1] + held]);
        } else last[1] += held;
      }
      return writeTable(type, table, rows, 2);
    }
    if (type === "ctts") return writeTable(type, table, repeated(readTable(table, 2), times), 2);
    if (type === "stss") return writeTable(type, table, repeated(readTable(table, 1), times, ([sample], time) => [sample + time * sampleCount]), 1);
    if (type === "stsc") return writeTable(type, table, repeated(readTable(table, 3), times, ([chunk, ...rest], time) => [chunk + time * chunkCount, ...rest]), 3);
    if (type === "stco") {
      return writeTable(type, table, repeated(readTable(table, 1), times, ([offset], time) => {
        if (offset < dataFrom || offset >= dataFrom + dataLength) throw new Error("data outside the mdat");
        return [offset + shift + time * dataLength];
      }), 1);
    }
    if (type === "stsz") {
      const fixed = table.readUInt32BE(4) !== 0;
      const sizes = fixed ? Buffer.alloc(0) : table.subarray(12, 12 + sampleCount * 4);
      return box(type, withUInt32(table.subarray(0, 12), 8, sampleCount * times), ...Array(times).fill(sizes));
    }
    return box(type, table);
  };
  let sampleCount = 0;
  let chunkCount = 0;
  const length = times * round;
  const loop = (boxes) => Buffer.concat(boxes.map(({ type, body: part }) => {
    if (type === "mdia" || type === "minf") return box(type, loop(childrenOf(part)));
    if (type === "mdhd") {
      header32(part);
      return box(type, withUInt32(part, 16, Math.round(length * track.scale)));
    }
    if (type === "tkhd") {
      if (part[0] !== 0) throw new Error("64-bit times");
      return box(type, withUInt32(part, 20, Math.round(length * movieScale)));
    }
    if (type === "edts") {
      const edits = only(childrenOf(part), "elst");
      if (edits[0] !== 0) throw new Error("64-bit times");
      const rows = readTable(edits, 3);
      // The last edit is the one that plays the samples.
      if (rows.length > 0) rows[rows.length - 1][0] = Math.round(length * movieScale);
      return box(type, writeTable("elst", edits, rows, 3));
    }
    if (type === "stbl") {
      const tables = childrenOf(part);
      sampleCount = only(tables, "stsz").readUInt32BE(8);
      chunkCount = only(tables, "stco").readUInt32BE(4);
      if (track.times.reduce((sum, [count]) => sum + count, 0) !== sampleCount) throw new Error("tables that don't agree");
      // What else there is (sdtp, sample groups) is a row for each sample that no player needs.
      return box(type, ...tables.filter((one) => ["stsd", "stts", "ctts", "stss", "stsc", "stsz", "stco"].includes(one.type)).map(loopTable));
    }
    return box(type, part);
  }));
  return box("trak", loop(childrenOf(body)));
}

// { head, seconds, dataFrom, dataLength, times } for a file whose moov comes before its mdat, or null for one that is long enough
// already or has something this doesn't know: it then plays once, as it is.
export function loopVideo(file) {
  const fd = fs.openSync(file, "r");
  try {
    const { size } = fs.fstatSync(fd);
    const start = Buffer.alloc(16);
    let ftyp = null;
    let moov = null;
    for (let at = 0, count = 0; at + 8 <= size && count < 64; count += 1) {
      fs.readSync(fd, start, 0, 16, at);
      const type = start.toString("latin1", 4, 8);
      const wide = start.readUInt32BE(0) === 1;
      const length = wide ? Number(start.readBigUInt64BE(8)) : start.readUInt32BE(0);
      if (length < 8 || at + length > size) return null;
      if (type === "mdat") return ftyp && moov ? loopIndex(ftyp, moov, at + (wide ? 16 : 8), length - (wide ? 16 : 8)) : null;
      if (type === "ftyp" || type === "moov") {
        if (length > maxIndexBytes) return null;
        const body = Buffer.alloc(length);
        fs.readSync(fd, body, 0, length, at);
        if (type === "ftyp") ftyp = body;
        else moov = body;
      }
      at += length;
    }
    return null;
  } catch {
    return null;
  } finally {
    fs.closeSync(fd);
  }
}

function loopIndex(ftyp, moov, dataFrom, dataLength) {
  const parts = childrenOf(moov.subarray(8));
  const { scale: movieScale } = header32(only(parts, "mvhd"));
  const tracks = parts.filter(({ type }) => type === "trak");
  const round = Math.max(...tracks.map(({ body }) => readTrack(body).seconds));
  const times = Math.min(Math.ceil(loopSeconds / round), Math.floor(maxLoopBytes / dataLength), Math.floor(maxIndexBytes / moov.length));
  // The lengths are 32-bit too: a file with a million units a second is over after 71 minutes.
  const units = Math.max(movieScale, ...tracks.map(({ body }) => readTrack(body).scale));
  const rounds = Math.min(times, Math.floor(0xffffffff / units / round));
  if (!movieScale || !Number.isFinite(round) || rounds < 2) return null;
  const write = (shift) => box("moov", ...parts.filter(({ type }) => type === "mvhd" || type === "trak").map(({ type, body }) => (type === "mvhd"
    ? box(type, withUInt32(body, 16, Math.round(rounds * round * movieScale)))
    : loopTrack(body, { round, times: rounds, movieScale, dataFrom, dataLength, shift }))));
  // The index is as long whatever its offsets are.
  const headLength = ftyp.length + write(0).length + 8;
  const mdat = Buffer.alloc(8);
  mdat.writeUInt32BE(8 + rounds * dataLength, 0);
  mdat.write("mdat", 4, "latin1");
  return { head: Buffer.concat([ftyp, write(headLength - dataFrom), mdat]), seconds: rounds * round, dataFrom, dataLength, times: rounds };
}

export const loopLength = ({ head, dataLength, times }) => head.length + times * dataLength;

// The bytes from start to end (included) of the longer video.
export function loopStream(file, { head, dataFrom, dataLength }, start, end) {
  return Readable.from((async function* read() {
    if (start < head.length) yield head.subarray(start, Math.min(head.length, end + 1));
    let at = Math.max(start, head.length) - head.length;
    const last = end - head.length;
    if (at > last) return;
    const handle = await fs.promises.open(file, "r");
    try {
      while (at <= last) {
        const within = at % dataLength;
        const chunk = Buffer.alloc(Math.min(256 * 1024, dataLength - within, last - at + 1));
        const { bytesRead } = await handle.read(chunk, 0, chunk.length, dataFrom + within);
        if (bytesRead === 0) throw new Error("the video became shorter");
        yield chunk.subarray(0, bytesRead);
        at += bytesRead;
      }
    } finally {
      await handle.close();
    }
  })(), { objectMode: false });
}
