import crypto from "node:crypto";
import dgram from "node:dgram";
import { isPort } from "./sip.js";
import { buildVani, parseVani, readRoster, restamp, rosterFlags, rosterItems, uriHash } from "./vani.js";

// The emulator's media: one RTP port (and its RTCP port, +1) per call, and per channel a mixer, as Vivox's servers mix
// (the SDK expects server-side mixing: one stream in, one stream out). Each member's RTP comes in on its own port, so
// whichever address it comes from (a player behind NAT) is the member's, and the mix goes back there (symmetric RTP).
//
// PCMU (G.711 mu-law, 8 kHz, 20 ms = 160 samples a packet) is decoded and mixed: every 20 ms each member gets the sum of
// the others' latest frame, in a stream of its own (its own SSRC, sequence and timestamps). A channel with a codec Core
// can't decode (the SDK's Opus or Siren, when it offers no PCMU) forwards each packet to the others as it is, which is
// right for two members and garbled for more. With echo on (config vivoxEcho), a member alone hears itself, for testing
// with one client.
//
// A member whose offer says a=setup:passive (every Vivox SDK's, 4.9.0002.30406 and .31672: "o=amsip", RTP/AVP) gets a
// frame every 20 ms from the start, silence while nobody talks, as a conference server's mixer sends: Vivox's servers
// are the mixer, and the SDK offers itself as the passive side. Other members (plain SIP clients) get frames only while
// someone talks, as before.
//
// A Vivox SDK's VIVOXVANI call with a=vx_payload_hdr_ver:2 (vani.js) is served as Vivox's conference server served it:
// every 20 ms each member gets one payload in a stream of its own, with the other members' latest frames (the speaker's
// and the channel's hashes in each, the three loudest) and, when the channel's members change and once a second, the
// roster. The roster is what completes the SDK's channel join and makes its participants (and their speaking state);
// forwarded frames alone left the join to time out (#489).

// G.711 mu-law (ITU-T G.711, as in every softphone).
const BIAS = 0x84;
const CLIP = 32635;
const decodeTable = new Int16Array(256);
for (let i = 0; i < 256; i++) {
  const u = ~i & 0xff;
  const t = (((u & 0x0f) << 3) + BIAS) << ((u & 0x70) >> 4);
  decodeTable[i] = u & 0x80 ? BIAS - t : t - BIAS;
}
export const ulawDecode = (byte) => decodeTable[byte & 0xff];
export function ulawEncode(sample) {
  let s = Math.max(-CLIP, Math.min(CLIP, sample | 0));
  const sign = s < 0 ? 0x80 : 0;
  if (sign) s = -s;
  s += BIAS;
  let exponent = 7;
  for (let mask = 0x4000; (s & mask) === 0 && exponent > 0; mask >>= 1) exponent--;
  const mantissa = (s >> (exponent + 3)) & 0x0f;
  return ~(sign | (exponent << 4) | mantissa) & 0xff;
}

// RTP (RFC 3550): { version, padding, marker, payloadType, sequence, timestamp, ssrc, payload } or null.
export function parseRtp(packet) {
  if (packet.length < 12 || packet[0] >> 6 !== 2) return null;
  const csrcs = packet[0] & 0x0f;
  let offset = 12 + csrcs * 4;
  if (packet[0] & 0x10) {
    if (packet.length < offset + 4) return null;
    offset += 4 + packet.readUInt16BE(offset + 2) * 4;
  }
  let end = packet.length;
  if (packet[0] & 0x20) end -= packet[packet.length - 1];
  if (end < offset) return null;
  return { version: 2, marker: (packet[1] & 0x80) !== 0, payloadType: packet[1] & 0x7f, sequence: packet.readUInt16BE(2),
    timestamp: packet.readUInt32BE(4), ssrc: packet.readUInt32BE(8), payload: packet.subarray(offset, end) };
}

export function buildRtp({ payloadType, sequence, timestamp, ssrc, marker = false, payload }) {
  const head = Buffer.alloc(12);
  head[0] = 0x80;
  head[1] = (marker ? 0x80 : 0) | (payloadType & 0x7f);
  head.writeUInt16BE(sequence & 0xffff, 2);
  head.writeUInt32BE(timestamp >>> 0, 4);
  head.writeUInt32BE(ssrc >>> 0, 8);
  return Buffer.concat([head, payload]);
}

export const frameSamples = 160;
const frameMs = 20;
const maxQueuedFrames = 6;
// 🟡 A VANI v2 channel's full roster goes out once a second (50 frames), besides on every change: a roster packet lost on
// UDP, or one that came before the SDK's session started, is made good within a second. Core's choice; how often Vivox's
// servers repeat it isn't recorded.
const rosterEveryFrames = 50;

// The RTP ports calls get: even ports of the range (RTP) with the next odd one (RTCP). A port already taken is skipped;
// with the range used up, the system picks (fine on this PC and the LAN, not through a router's forwarded range).
export function parsePortRange(value, fallback = { min: 5062, max: 5199 }) {
  const match = /^\s*(\d{1,5})\s*-\s*(\d{1,5})\s*$/.exec(String(value ?? ""));
  if (!match) return fallback;
  const [min, max] = [Number(match[1]), Number(match[2])];
  return min >= 1024 && max <= 65535 && min < max ? { min, max } : fallback;
}

function bindUdp(port, host) {
  return new Promise((resolve, reject) => {
    const socket = dgram.createSocket("udp4");
    socket.once("error", (error) => {
      socket.close();
      reject(error);
    });
    socket.bind(port, host, () => {
      socket.removeAllListeners("error");
      resolve(socket);
    });
  });
}

export function createMedia({ range = { min: 5062, max: 5199 }, host, echo = false, allows = () => true, say = () => {} } = {}) {
  const used = new Set();
  const channels = new Map();
  const calls = new Map();

  async function allocate() {
    const address = typeof host === "function" ? host() : host;
    const first = range.min % 2 ? range.min + 1 : range.min;
    for (let port = first; port + 1 <= range.max; port += 2) {
      if (used.has(port)) continue;
      let rtp = null;
      try {
        rtp = await bindUdp(port, address);
        const rtcp = await bindUdp(port + 1, address);
        used.add(port);
        return { rtp, rtcp, port };
      } catch {
        rtp?.close();
      }
    }
    const rtp = await bindUdp(0, address);
    const rtcp = await bindUdp(0, address);
    say(`RTP ports ${range.min}-${range.max} are all taken: this call uses port ${rtp.address().port}, which a router won't forward`);
    return { rtp, rtcp, port: rtp.address().port };
  }

  // The mixer's clock: while a channel has a PCMU member, every 20 ms of real time is one frame. Node's timers on Windows
  // fire late and in bursts (the system timer's 15.6 ms), so each tick makes as many frames as are due since the start,
  // keeping the streams at 50 packets a second.
  function startClock(channel) {
    if (channel.clock) return;
    channel.started = performance.now();
    channel.frames = 0;
    channel.clock = setInterval(() => {
      const due = Math.floor((performance.now() - channel.started) / frameMs) - channel.frames;
      for (let i = 0; i < Math.min(due, 10); i++) {
        mixFrame(channel);
        vaniFrame(channel);
      }
      channel.frames += due;
    }, 10);
  }
  const needsClock = (channel) => [...channel.members.values()].some((member) => member.codec.mixable || member.vani);

  // One 20 ms payload to each VANI v2 member: the others' queued frames and the roster's next item, if any is due.
  function vaniFrame(channel) {
    const members = [...channel.members.values()].filter((member) => member.vani);
    if (!members.length) return;
    channel.vaniTicks = (channel.vaniTicks ?? 0) + 1;
    const frames = new Map();
    for (const member of members) {
      const queue = member.vani.queue;
      if (member.primed && queue.length) frames.set(member, queue.shift());
      else if (queue.length >= 2) member.primed = true;
      if (!queue.length && !frames.has(member)) member.primed = false;
    }
    const fullRoster = channel.vaniTicks % rosterEveryFrames === 0;
    let roster = null;
    for (const receiver of members) {
      if (receiver.vani.rosterVersion !== channel.rosterVersion || (fullRoster && !receiver.vani.rosterQueue.length)) {
        roster ??= vaniRoster(channel);
        receiver.vani.rosterQueue = [...roster];
        receiver.vani.rosterVersion = channel.rosterVersion;
      }
    }
    if (roster && channel.departed.length) channel.departed = channel.departed.filter((gone) => --gone.rosters > 0);
    const step = (channel.rate ?? 32000) / (1000 / frameMs);
    for (const receiver of members) {
      if (!receiver.remote) continue;
      const alone = members.length === 1;
      const items = [...frames].filter(([member]) => member !== receiver || (alone && echo)).flatMap(([, packet]) => packet)
        .sort((a, b) => Number((b.flags & 0x120) === 0) - Number((a.flags & 0x120) === 0) || b.energy - a.energy).slice(0, 3);
      const rosterItem = receiver.vani.rosterQueue.shift();
      if (!items.length && !rosterItem) {
        receiver.out.timestamp += step;
        receiver.out.silent = true;
        continue;
      }
      send(receiver, buildRtp({ payloadType: receiver.codec.pt, sequence: receiver.out.sequence++, timestamp: receiver.out.timestamp,
        ssrc: receiver.out.ssrc, marker: receiver.out.silent, payload: buildVani(rosterItem ? [...items, rosterItem] : items) }));
      receiver.out.timestamp += step;
      receiver.out.silent = false;
    }
  }

  // The roster's items: every member in the channel's audio, and those who left lately as out of it.
  function vaniRoster(channel) {
    const records = [...channel.members.values()].filter((member) => member.vani).map((member) => ({ uri: member.vani.uri, flags: rosterFlags.inAudio }));
    for (const gone of channel.departed) records.push({ uri: gone.uri, flags: rosterFlags.notInAudio | rosterFlags.notInText });
    const items = rosterItems(channel.hash, records);
    if (channel.loggedRoster !== channel.rosterVersion) {
      channel.loggedRoster = channel.rosterVersion;
      const listed = items.flatMap(readRoster).map((record) => `${record.uri} (${record.userHash.toString(16)}${record.flags & rosterFlags.inAudio ? "" : ", left"})`);
      say(`Channel ${channel.name} (hash ${channel.hash.toString(16)}): roster ${listed.join(", ")}`);
    }
    return items;
  }
  function stopClock(channel) {
    clearInterval(channel.clock);
    channel.clock = null;
  }

  function mixFrame(channel) {
    const members = [...channel.members.values()].filter((member) => member.codec.mixable);
    const frames = new Map();
    for (const member of members) {
      if (member.primed && member.queue.length) frames.set(member, member.queue.shift());
      else if (member.queue.length >= 2) member.primed = true;
      if (!member.queue.length && !frames.has(member)) member.primed = false;
    }
    for (const receiver of members) {
      if (!receiver.remote) continue;
      const alone = members.length === 1;
      const sources = [...frames].filter(([member]) => member !== receiver || (alone && echo));
      if (!sources.length && !receiver.sendsFirst) {
        receiver.out.timestamp += frameSamples;
        receiver.out.silent = true;
        continue;
      }
      const payload = Buffer.alloc(frameSamples);
      for (let i = 0; i < frameSamples; i++) {
        let sum = 0;
        for (const [, frame] of sources) sum += frame[i];
        payload[i] = ulawEncode(sum);
      }
      send(receiver, buildRtp({ payloadType: receiver.codec.pt, sequence: receiver.out.sequence++, timestamp: receiver.out.timestamp,
        ssrc: receiver.out.ssrc, marker: receiver.out.silent, payload }));
      receiver.out.timestamp += frameSamples;
      receiver.out.silent = false;
    }
  }

  function send(member, packet) {
    try {
      member.rtp.send(packet, member.remote.port, member.remote.address);
    } catch (error) {
      // This member gets nothing until a packet of its own says where it is; the others' streams go on.
      say(`RTP: can't send to ${member.label} at ${member.remote.address}:${member.remote.port} (${error.code ?? error.message})`);
      member.remote = null;
      return;
    }
    member.stats.sent++;
    if (member.stats.sent === 1) say(`RTP: first packet to ${member.label} at ${member.remote.address}:${member.remote.port} from port ${member.port}${member.sendsFirst && !member.stats.received ? " (its offer is a=setup:passive, so the server's stream goes first)" : ""}`);
  }

  function onRtp(member, packet, from) {
    if (!allows(from.address)) return;
    const rtp = parseRtp(packet);
    if (!rtp) return;
    member.stats.received++;
    member.heard = Date.now();
    if (!member.remote || member.remote.address !== from.address || member.remote.port !== from.port) {
      say(`RTP: ${member.label} sends from ${from.address}:${from.port}${member.remote ? ` (was ${member.remote.address}:${member.remote.port})` : ""}, payload type ${rtp.payloadType}, ${rtp.payload.length} bytes`);
      member.remote = { address: from.address, port: from.port };
    }
    if (member.stats.received === 1) say(`RTP: first packet from ${member.label} on port ${member.port} (payload type ${rtp.payloadType}, ssrc ${rtp.ssrc}, ${rtp.payload.length} bytes)`);
    const channel = channels.get(member.channel);
    if (!channel) return;
    if (member.codec.mixable && rtp.payloadType === member.codec.pt) {
      for (let at = 0; at + frameSamples <= rtp.payload.length; at += frameSamples) {
        const frame = new Int16Array(frameSamples);
        for (let i = 0; i < frameSamples; i++) frame[i] = ulawDecode(rtp.payload[at + i]);
        member.queue.push(frame);
      }
      while (member.queue.length > maxQueuedFrames) member.queue.shift();
      return;
    }
    const vani = member.vani && rtp.payloadType === member.codec.pt ? parseVani(rtp.payload) : null;
    if (vani) {
      // Its audio items go out in the next frames with its hash and the channel's; its app data (type 10) and anything
      // else isn't passed on.
      const audio = vani.items.filter((item) => item.userHash !== undefined && item.flags !== 64);
      if (audio.length && !member.vani.named) {
        member.vani.named = true;
        say(`RTP: ${member.label}'s frames name user ${audio[0].userHash.toString(16)} in channel ${audio[0].sessionHash.toString(16)}; passed on as ${member.vani.hash.toString(16)} in ${channel.hash.toString(16)}`);
      }
      if (audio.length) member.vani.queue.push(audio.map((item) => restamp(item, member.vani.hash, channel.hash)));
      while (member.vani.queue.length > maxQueuedFrames) member.vani.queue.shift();
      return;
    }
    if (member.vani && !member.vani.unparsed) {
      member.vani.unparsed = true;
      say(`RTP: ${member.label} sent a payload that isn't VIVOXVANI v2 (payload type ${rtp.payloadType}, ${rtp.payload.length} bytes); forwarded as it is`);
    }
    // Not decodable here (another codec, or a payload type the call didn't agree on): forwarded as it is.
    for (const other of channel.members.values()) {
      if ((other === member && !(echo && channel.members.size === 1)) || !other.remote) continue;
      send(other, packet);
    }
  }

  return {
    // A call joining a channel: binds its ports and returns { port } for the SDP answer. remote: the SDP's address and
    // port, used until the member's first packet says where it really is.
    // sendsFirst: the offer's a=setup:passive (the SDK waits for the server's stream).
    // uri, channelUri: the caller's SIP URI (From) and the channel's (the INVITE's), for VANI v2's roster and hashes.
    async join({ callId, channel, label, codec, remote, sendsFirst = false, uri = null, channelUri = null }) {
      const { rtp, rtcp, port } = await allocate();
      const vani = codec.name === "VIVOXVANI" && uri && (codec.attributes ?? []).some((attribute) => /^vx_payload_hdr_ver:\s*2$/i.test(attribute.trim()));
      const member = { callId, channel, label, codec, port, rtp, rtcp, remote: isPort(remote?.port) ? remote : null, queue: [], primed: false, sendsFirst,
        vani: vani ? { uri, hash: uriHash(uri), queue: [], rosterQueue: [], rosterVersion: -1 } : null,
        out: { ssrc: crypto.randomBytes(4).readUInt32BE(0), sequence: crypto.randomBytes(2).readUInt16BE(0), timestamp: crypto.randomBytes(4).readUInt32BE(0), silent: true },
        heard: Date.now(), stats: { received: 0, sent: 0, rtcp: 0, joined: Date.now() } };
      rtp.on("message", (packet, from) => onRtp(member, packet, from));
      rtp.on("error", (error) => say(`RTP port ${port}: ${error.message}`));
      rtcp.on("message", (packet, from) => {
        if (!allows(from.address)) return;
        member.stats.rtcp++;
        member.heard = Date.now();
      });
      rtcp.on("error", () => {});
      if (!channels.has(channel)) channels.set(channel, { name: channel, members: new Map(), clock: null, rosterVersion: 0, departed: [] });
      const room = channels.get(channel);
      if (vani) {
        room.hash ??= uriHash(channelUri ?? `sip:${channel}@${String(uri).split("@")[1] ?? ""}`);
        room.rate ??= codec.rate;
        room.departed = room.departed.filter((gone) => gone.uri !== member.vani.uri);
        room.rosterVersion++;
      }
      room.members.set(callId, member);
      calls.set(callId, member);
      if (codec.mixable || vani) startClock(room);
      const others = [...room.members.values()].filter((other) => other !== member);
      const mixed = others.filter((other) => other.codec.mixable === codec.mixable && other.codec.name === codec.name).length;
      say(`Channel ${channel}: ${label} joined on RTP port ${port} (${codec.name}/${codec.rate}, ${codec.mixable ? "mixed" : vani ? `VANI v2 frames with a roster, user hash ${member.vani.hash.toString(16)}` : "forwarded as is"}); ` +
        `${room.members.size} in the channel${others.length > mixed ? `, ${others.length - mixed} of them on another codec (they won't hear each other)` : ""}`);
      return { port };
    },

    // A re-INVITE's new address for the call, or null for none (on hold), until its audio says where it is.
    update(callId, remote) {
      const member = calls.get(callId);
      if (member && (remote === null || isPort(remote?.port)) && !member.stats.received) member.remote = remote;
    },

    leave(callId, why = "left") {
      const member = calls.get(callId);
      if (!member) return null;
      calls.delete(callId);
      used.delete(member.port);
      member.rtp.close();
      member.rtcp.close();
      const room = channels.get(member.channel);
      room?.members.delete(callId);
      if (room && member.vani) {
        // 🟡 The others' roster says it left (0x2 and 0x200, in the next three full rosters, against a lost packet); how
        // Vivox's servers dropped a member isn't recorded, and the SDK may also drop one whose frames stop.
        room.departed.push({ uri: member.vani.uri, rosters: 3 });
        room.rosterVersion++;
      }
      if (room && !needsClock(room)) stopClock(room);
      if (room && room.members.size === 0) channels.delete(member.channel);
      const seconds = ((Date.now() - member.stats.joined) / 1000).toFixed(1);
      say(`Channel ${member.channel}: ${member.label} ${why} after ${seconds} s (RTP in ${member.stats.received}, out ${member.stats.sent}, RTCP in ${member.stats.rtcp}); ${room?.members.size ?? 0} left in the channel`);
      return member;
    },

    // Whether any audio has come from the call.
    received: (callId) => Boolean(calls.get(callId)?.stats.received),
    // When its last audio or RTCP came, or it joined.
    heard: (callId) => calls.get(callId)?.heard ?? 0,
    has: (callId) => calls.has(callId),
    channels: () => [...channels.values()].map((room) => ({ name: room.name, members: [...room.members.values()].map((member) => ({ label: member.label, codec: member.codec.name, port: member.port, ...member.stats })) })),

    close() {
      for (const callId of [...calls.keys()]) this.leave(callId, "dropped (backend closing)");
    }
  };
}
