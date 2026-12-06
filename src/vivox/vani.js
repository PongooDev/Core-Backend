// The Vivox SDK's VIVOXVANI payload, version 2 (the offer's a=vx_payload_hdr_ver:2), as a Vivox conference server sends
// it. Read from 11.20's vivoxsdk_x64.dll 4.10.0000.32327 (CL-10297577): the decoder 0x1800393F0 (vani_recv_and_decode
// 0x180162C60), the encoder 0x180038360 (vani_encode_and_send 0x18018C3A0), VivoxMedia::MtiInboundPayload 0x1801E9BA0.
//
// A payload is a 2-byte header (0x60, then 1 or 3) and items. An item's 2-byte header holds its length, header
// included (b0 << 2 | b1 >> 6, at most 1023), and its type (b1 & 0x3F: 1, 3, 5, 7, 8, 9 or 10; the audio ones are the
// codec, VIVOXVANI_V2_AUDIO_DATA_MONO_*). An audio item goes on with 16 bytes, big-endian: the speaker's user hash, the
// channel's (session) hash, an energy (the decoder keeps the three loudest) and flags (2 or 4: 12 bytes of position
// follow; 0x100 or 0x20: no audio), then the codec's frame (at most 0x16C bytes). Type 10 is app data (vx_vxd).
//
// An item whose flags are exactly 64 is the roster, and runs to the end of the payload: records of 16 bytes, big-endian
// [length of what follows][flags][channel hash][user hash], then the member's SIP URI, NUL-terminated (at most 64
// characters). Flags 0x1 / 0x2: in the channel's audio or not (0x100 / 0x200 the same for text). The SDK adds a member
// it has no participant for when 0x1 is set (VoiceProcessorSession 0x18018DBC0), and the record naming the player's own
// URI is what completes its channel join: evt_participant_added with is_current_user, on which 11.20's
// VivoxClientApi::Channel::HandleEvent (exe RVA 0x45593E0) sets ChannelStateConnected and calls
// onChannelJoined. Without a roster the join times out after 120 s ("Failed join channel: Timed out", #489).
//
// The hashes are Bob Jenkins' lookup3 hashlittle (initval 0, vivoxsdk 0x180268B90) of "sip:<user>@<domain>"
// (0x180131090): a member's of its account URI, the channel's of the channel URI (VoiceProcessor::UpdateSession
// 0x18012AF00 keys sessions by it, and the player by its own).

export const vaniHeader = Buffer.from([0x60, 0x01]);
export const rosterFlags = { inAudio: 0x1, notInAudio: 0x2, inText: 0x100, notInText: 0x200 };
const rosterItemFlags = 64;
const maxItem = 1023;
const audioTypes = new Set([1, 3, 5, 7, 8, 9]);

export function hashlittle(text, initval = 0) {
  const key = Buffer.isBuffer(text) ? text : Buffer.from(String(text), "utf8");
  const rot = (x, k) => ((x << k) | (x >>> (32 - k))) >>> 0;
  let length = key.length;
  let a = (0xdeadbeef + length + initval) >>> 0;
  let b = a;
  let c = a;
  let at = 0;
  while (length > 12) {
    a = (a + key.readUInt32LE(at)) >>> 0;
    b = (b + key.readUInt32LE(at + 4)) >>> 0;
    c = (c + key.readUInt32LE(at + 8)) >>> 0;
    a = (a - c) >>> 0; a = (a ^ rot(c, 4)) >>> 0; c = (c + b) >>> 0;
    b = (b - a) >>> 0; b = (b ^ rot(a, 6)) >>> 0; a = (a + c) >>> 0;
    c = (c - b) >>> 0; c = (c ^ rot(b, 8)) >>> 0; b = (b + a) >>> 0;
    a = (a - c) >>> 0; a = (a ^ rot(c, 16)) >>> 0; c = (c + b) >>> 0;
    b = (b - a) >>> 0; b = (b ^ rot(a, 19)) >>> 0; a = (a + c) >>> 0;
    c = (c - b) >>> 0; c = (c ^ rot(b, 4)) >>> 0; b = (b + a) >>> 0;
    length -= 12;
    at += 12;
  }
  if (length === 0) return c;
  const byte = (i) => (i < length ? key[at + i] : 0);
  a = (a + (byte(0) | (byte(1) << 8) | (byte(2) << 16) | (byte(3) << 24))) >>> 0;
  if (length > 4) b = (b + (byte(4) | (byte(5) << 8) | (byte(6) << 16) | (byte(7) << 24))) >>> 0;
  if (length > 8) c = (c + (byte(8) | (byte(9) << 8) | (byte(10) << 16) | (byte(11) << 24))) >>> 0;
  c = (c ^ b) >>> 0; c = (c - rot(b, 14)) >>> 0;
  a = (a ^ c) >>> 0; a = (a - rot(c, 11)) >>> 0;
  b = (b ^ a) >>> 0; b = (b - rot(a, 25)) >>> 0;
  c = (c ^ b) >>> 0; c = (c - rot(b, 16)) >>> 0;
  a = (a ^ c) >>> 0; a = (a - rot(c, 4)) >>> 0;
  b = (b ^ a) >>> 0; b = (b - rot(a, 14)) >>> 0;
  c = (c ^ b) >>> 0; c = (c - rot(b, 24)) >>> 0;
  return c;
}

// "sip:<user>@<domain>" of a SIP URI or From/To value, without parameters, as the SDK hashes it.
export const plainUri = (uri) => String(uri ?? "").trim().replace(/^.*<([^>]*)>.*$/, "$1").split(";")[0];
export const uriHash = (uri) => hashlittle(plainUri(uri));

const itemHead = (length, type) => Buffer.from([length >> 2, ((length & 3) << 6) | (type & 0x3f)]);

// A member's payload: { header, items: [{ type, raw (whole item), userHash, sessionHash, energy, flags }] }, or null
// when it isn't VANI v2. Items the decoder wouldn't take end the walk, as they end the SDK's.
export function parseVani(payload) {
  if (!payload || payload.length < 2 || (payload[0] & 0xe0) !== 0x60) return null;
  const version = ((payload[0] & 0x1f) << 8) | payload[1];
  if (version !== 1 && version !== 3) return null;
  const items = [];
  let at = 2;
  while (at + 2 <= payload.length) {
    const length = (payload[at] << 2) | (payload[at + 1] >> 6);
    const type = payload[at + 1] & 0x3f;
    if (length < 2 || at + length > payload.length || !(audioTypes.has(type) || type === 10)) break;
    const raw = payload.subarray(at, at + length);
    const item = { type, raw };
    if (audioTypes.has(type) && length >= 18) {
      item.userHash = raw.readUInt32BE(2);
      item.sessionHash = raw.readUInt32BE(6);
      item.energy = raw.readUInt32BE(10);
      item.flags = raw.readUInt32BE(14);
    }
    items.push(item);
    if (item.flags === rosterItemFlags) break;
    at += length;
  }
  return { header: payload.subarray(0, 2), items };
}

// An audio item as the server passes it on: the speaker's and the channel's hashes in it.
export function restamp(item, userHash, sessionHash) {
  const raw = Buffer.from(item.raw);
  raw.writeUInt32BE(userHash >>> 0, 2);
  raw.writeUInt32BE(sessionHash >>> 0, 6);
  return { ...item, raw, userHash, sessionHash };
}

// Roster items for a channel's members ([{ uri, flags }]), split so that each fits an item (a roster item ends its
// payload, so each goes in a payload of its own).
export function rosterItems(sessionHash, members) {
  const items = [];
  let records = [];
  let size = 18;
  const flush = () => {
    if (!records.length) return;
    const head = Buffer.alloc(16);
    head.writeUInt32BE(rosterItemFlags, 12);
    const body = Buffer.concat([head, ...records]);
    items.push(Buffer.concat([itemHead(body.length + 2, 1), body]));
    records = [];
    size = 18;
  };
  for (const { uri, flags } of members) {
    const text = Buffer.from(`${plainUri(uri).slice(0, 64)}\0`, "utf8");
    const record = Buffer.alloc(16 + text.length);
    record.writeUInt32BE(text.length, 0);
    record.writeUInt32BE(flags >>> 0, 4);
    record.writeUInt32BE(sessionHash >>> 0, 8);
    record.writeUInt32BE(uriHash(uri), 12);
    text.copy(record, 16);
    if (size + record.length > maxItem) flush();
    records.push(record);
    size += record.length;
  }
  flush();
  return items;
}

// What the SDK reads out of a roster item: [{ flags, sessionHash, userHash, uri }] (for tests and logs).
export function readRoster(item) {
  const records = [];
  let at = 18;
  while (at + 16 <= item.length) {
    const length = item.readUInt32BE(at);
    if (at + 16 + length > item.length) break;
    const text = item.subarray(at + 16, at + 16 + length);
    const end = text.indexOf(0);
    records.push({ flags: item.readUInt32BE(at + 4), sessionHash: item.readUInt32BE(at + 8), userHash: item.readUInt32BE(at + 12),
      uri: text.subarray(0, end < 0 ? text.length : end).toString("utf8") });
    at += 16 + length;
  }
  return records;
}

export const buildVani = (items) => Buffer.concat([vaniHeader, ...items.map((item) => item.raw ?? item)]);
