import crypto from "node:crypto";
import http from "node:http";

// MatchmakingServiceClient's connection: a WebSocket with the ticket in its Authorization header, which the browser-style
// WebSocket can't send. Server frames are unmasked text; client frames are masked.
// Neither the connection nor a message is waited for longer than waitMs: a test that waits for ever names neither itself nor what it waits for.
const waitMs = 60_000;

export function matchmakingClient(port, authorization) {
  return new Promise((resolve, reject) => {
    const request = http.request({
      host: "127.0.0.1", port, path: "/",
      headers: { Connection: "Upgrade", Upgrade: "websocket", "Sec-WebSocket-Version": "13",
        "Sec-WebSocket-Key": crypto.randomBytes(16).toString("base64"), Authorization: authorization }
    });
    request.on("error", reject);
    // An answer without the upgrade, such as a refused ticket's.
    request.on("response", (response) => reject(new Error(`The matchmaking service answered ${response.statusCode} instead of opening the WebSocket`)));
    const connecting = setTimeout(() => request.destroy(new Error(`The matchmaking service didn't open the WebSocket in ${waitMs / 1000} s`)), waitMs);
    request.on("close", () => clearTimeout(connecting));
    request.on("upgrade", (response, socket, head) => {
      clearTimeout(connecting);
      const messages = [];
      const waiters = [];
      let buffer = Buffer.alloc(0);
      let closed = false;
      // The status of the service's close frame.
      let closeCode = null;
      // Its reason: the error code the client reports (#186).
      let closeReason = null;
      let last = "none";
      const deliver = (text) => {
        last = text.slice(0, 200);
        if (waiters.length) waiters.shift()(text);
        else messages.push(text);
      };
      const receive = (chunk) => {
        buffer = Buffer.concat([buffer, chunk]);
        while (buffer.length >= 2) {
          const opcode = buffer[0] & 0x0f;
          let length = buffer[1] & 0x7f;
          let offset = 2;
          if (length === 126) {
            length = buffer.readUInt16BE(2);
            offset = 4;
          }
          if (buffer.length < offset + length) return;
          const frame = buffer.subarray(offset, offset + length);
          buffer = buffer.subarray(offset + length);
          if (opcode === 0x1) deliver(frame.toString("utf8"));
          if (opcode === 0x8) {
            closed = true;
            closeCode = frame.length >= 2 ? frame.readUInt16BE(0) : null;
            closeReason = frame.subarray(2).toString("utf8");
          }
        }
      };
      // What the server sent with its handshake comes with the upgrade, not as data.
      receive(head);
      socket.on("data", receive);
      socket.on("close", () => {
        closed = true;
        while (waiters.length) waiters.shift()(null);
      });
      const send = (text) => {
        const payload = Buffer.from(text);
        const mask = crypto.randomBytes(4);
        const masked = Buffer.from(payload.map((byte, index) => byte ^ mask[index % 4]));
        socket.write(Buffer.concat([Buffer.from([0x81, 0x80 | payload.length]), mask, masked]));
      };
      const nextMessage = () => {
        const waiting = new Promise((done, fail) => {
          const waiter = (text) => { clearTimeout(timer); done(text); };
          const timer = setTimeout(() => {
            waiters.splice(waiters.indexOf(waiter), 1);
            fail(new Error(`No matchmaking message came in ${waitMs / 1000} s; the last one was ${last}`));
          }, waitMs);
          timer.unref();
          waiters.push(waiter);
        });
        // A test may race the next message against a delay and leave it.
        waiting.catch(() => {});
        return waiting;
      };
      resolve({
        send,
        next: () => (messages.length ? Promise.resolve(messages.shift()) : closed ? Promise.resolve(null) : nextMessage()),
        closeCode: () => closeCode,
        closeReason: () => closeReason,
        close: () => socket.destroy()
      });
    });
    request.end();
  });
}

export const authorizationOf = ({ ticketType, payload, signature }) => `Epic-Signed ${ticketType} ${payload} ${signature}`;
