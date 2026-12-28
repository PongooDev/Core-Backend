import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loopLength, loopStream, loopVideo } from "../src/services/content/videoloop.js";

// PongooDev/CoreV2#1162: a video on Party Royale's screens repeats (services/content/videoloop.js).
const u32 = (...values) => { const b = Buffer.alloc(values.length * 4); values.forEach((value, at) => b.writeUInt32BE(value, at * 4)); return b; };
const box = (type, ...parts) => { const body = Buffer.concat(parts); return Buffer.concat([u32(body.length + 8), Buffer.from(type, "latin1"), body]); };
const track = (scale, stts, sizes, offsets, extra = []) => box("trak",
  box("tkhd", u32(0, 0, 0, 1, 0, 100), Buffer.alloc(60)), box("edts", box("elst", u32(0, 1, 100, 0, 0x10000))),
  box("mdia", box("mdhd", u32(0, 0, 0, scale, 100, 0)), box("hdlr", u32(0)), box("minf", box("stbl", box("stsd", u32(0, 0)),
    box("stts", u32(0, stts.length, ...stts.flat())), ...extra, box("stsc", u32(0, 1, 1, 1, 1)),
    box("stsz", u32(0, 0, sizes.length, ...sizes)), box("stco", u32(0, offsets.length, ...offsets))))));
// A picture track of 3 seconds and a sound track of 2.
const video = (from) => Buffer.concat([box("ftyp", Buffer.from("isom")), box("moov", box("mvhd", u32(0, 0, 0, 1000, 3000), Buffer.alloc(80)),
  track(10, [[3, 10]], [2, 2, 2], [from, from + 3, from + 6], [box("stss", u32(0, 1, 1))]), track(100, [[2, 100]], [1, 1], [from + 2, from + 5])),
box("mdat", Buffer.from("AAaBBbCC"))]);
const table = (buffer, type, nth, columns) => {
  let at = -1;
  for (let k = 0; k <= nth; k += 1) at = buffer.indexOf(type, at + 1, "latin1");
  return Array.from({ length: buffer.readUInt32BE(at + 8) }, (_, row) => Array.from({ length: columns }, (__, column) => buffer.readUInt32BE(at + 12 + (row * columns + column) * 4)));
};
const read = async (stream) => { const parts = []; for await (const part of stream) parts.push(part); return Buffer.concat(parts); };

test("a short video is sent over and over, sound and picture together", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "video-loop-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "short.mp4");
  const from = video(0).length - 8;
  fs.writeFileSync(file, video(from));
  const loop = loopVideo(file);
  assert.equal(loop.times, 2400);
  assert.equal(loop.seconds, 7200);
  const all = await read(loopStream(file, loop, 0, loopLength(loop) - 1));
  assert.equal(all.length, loopLength(loop));

  const pictures = table(all, "stco", 0, 1).flat();
  const sounds = table(all, "stco", 1, 1).flat();
  assert.equal(pictures.length, 7200);
  assert.deepEqual([0, 1, 2, 3, 7199].map((at) => all.toString("latin1", pictures[at], pictures[at] + 2)), ["AA", "BB", "CC", "AA", "CC"]);
  assert.deepEqual([0, 1, 2, 4799].map((at) => all.toString("latin1", sounds[at], sounds[at] + 1)), ["a", "b", "a", "b"]);
  assert.deepEqual(table(all, "stss", 0, 1).flat().slice(0, 3), [1, 4, 7]);
  assert.deepEqual(table(all, "stsc", 0, 3).slice(0, 2), [[1, 1, 1], [4, 1, 1]]);
  // The sound's last sample is held until the picture is through.
  assert.deepEqual(table(all, "stts", 1, 2).slice(0, 4), [[1, 100], [1, 200], [1, 100], [1, 200]]);
  assert.equal(all.readUInt32BE(all.indexOf("mvhd", 0, "latin1") + 20), 7200000);

  // Any part of it, as the player asks for it.
  for (const [start, end] of [[0, 3], [loop.head.length - 4, loop.head.length + 20], [pictures[4000], pictures[4000] + 9], [all.length - 3, all.length - 1]]) {
    assert.deepEqual(await read(loopStream(file, loop, start, end)), all.subarray(start, end + 1));
  }
});

test("a video this doesn't know plays once, as it is", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "video-loop-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "odd.mp4");
  for (const bytes of [Buffer.from("no video"), video(5), Buffer.concat([box("ftyp"), box("moov", box("mvhd", u32(0, 0, 0, 1000, 3000))), box("mdat", Buffer.alloc(4))])]) {
    fs.writeFileSync(file, bytes);
    assert.equal(loopVideo(file), null);
  }
});
