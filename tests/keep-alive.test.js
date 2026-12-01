import assert from "node:assert/strict";
import net from "node:net";
import test from "node:test";
import { startBackend } from "./helpers.js";

const request = "GET /core/api/status HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: keep-alive\r\n\r\n";

// Core-Backend #467: the game's libcurl keeps its connections for good and sends on one without checking it, and can't
// resend a POST it already sent. A keep-alive timeout that came due while the event loop was busy (10.40's first catalog
// took about 9 seconds) fired before the waiting request was read, and the socket was reset under it.
test("a keep-alive connection idle through a busy event loop still answers the request waiting on it", async () => {
  const backend = await startBackend();
  const socket = net.connect(backend.port, "127.0.0.1");
  try {
    let received = "";
    let reset = null;
    socket.setEncoding("utf8");
    socket.on("data", (chunk) => { received += chunk; });
    socket.on("error", (error) => { reset = error; });
    const answers = (count) => new Promise((resolve, reject) => {
      const deadline = Date.now() + 5000;
      const check = () => {
        if (received.split("HTTP/1.1 200").length - 1 >= count) return resolve();
        if (reset || socket.destroyed) return reject(reset ?? new Error("connection closed"));
        if (Date.now() > deadline) return reject(new Error(`no answer ${count}: ${received.slice(0, 200)}`));
        setTimeout(check, 10);
      };
      check();
    });

    socket.write(request);
    await answers(1);
    assert.doesNotMatch(received, /Keep-Alive: timeout=/i);

    // The second request is sent, then the event loop is held past Node's default keep-alive timeout (5 seconds).
    socket.write(request);
    await new Promise((resolve) => setTimeout(resolve, 20));
    const until = Date.now() + 5500;
    while (Date.now() < until) { /* busy, like a slow first catalog */ }

    await answers(2);
  } finally {
    socket.destroy();
    backend.close();
  }
});
