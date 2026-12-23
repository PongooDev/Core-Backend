import { test } from "node:test";
import assert from "node:assert/strict";
import tls from "node:tls";
import { once } from "node:events";
import http from "node:http";
import net from "node:net";
import { enableProxy } from "../src/proxy.js";
import { certUserAgent, openTunnel, send, startBackend } from "./helpers.js";

test("plain HTTP proxy requests are routed by path", async () => {
  const backend = await startBackend();
  const host = "fortnite-public-service-prod11.ol.epicgames.com";

  try {
    const response = await send({
      host: "127.0.0.1",
      port: backend.port,
      path: `http://${host}/fortnite/api/version`,
      headers: { Host: host, "User-Agent": certUserAgent }
    });

    assert.equal(response.status, 404);
    const [entry] = backend.unknownLog("3532353");
    assert.equal(entry.host, host);
    assert.equal(entry.url, "/fortnite/api/version");
  } finally {
    backend.close();
  }
});

test("OPTIONS * is answered, and a request target that is no URL is refused", async () => {
  const backend = await startBackend();
  try {
    const ask = (method, target) => send({ host: "127.0.0.1", port: backend.port, method, path: target });
    const options = await ask("OPTIONS", "*");
    assert.equal(options.status, 204);
    assert.match(options.headers.allow, /GET/);
    assert.equal((await ask("GET", "*")).status, 400);
    assert.equal((await ask("GET", "http://[")).status, 404); // Express finds no path in it
  } finally {
    backend.close();
  }
});

test("HTTPS requests through a CONNECT tunnel get a certificate for their host and are routed by path", async () => {
  const backend = await startBackend();
  const host = "account-public-service-prod03.ol.epicgames.com";

  try {
    const tunnel = await openTunnel(backend.port, host);
    assert.equal(tls.checkServerIdentity(host, tunnel.getPeerCertificate()), undefined);

    const response = await send({
      createConnection: () => tunnel,
      path: "/account/api/oauth/unrouted",
      headers: { Host: host, "User-Agent": certUserAgent }
    });

    assert.equal(response.status, 404);
    const [entry] = backend.unknownLog("3532353");
    assert.equal(entry.host, host);
    assert.equal(entry.url, "/account/api/oauth/unrouted");
  } finally {
    backend.close();
  }
});

test("the proxy keeps the certificates of the hosts used last, and closes a connection it can't handle", async () => {
  const server = http.createServer((req, res) => res.end("ok"));
  await enableProxy(server, (target) => {
    if (target.startsWith("fails.")) throw new Error("no such host");
    return false;
  }, { maxCertificates: 2 });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address();
  const certificateOf = async (host) => {
    const tunnel = await openTunnel(port, host);
    const { fingerprint256 } = tunnel.getPeerCertificate();
    tunnel.destroy();
    return fingerprint256;
  };
  try {
    const first = await certificateOf("a.example.com");
    const second = await certificateOf("b.example.com");
    assert.equal(await certificateOf("a.example.com"), first);
    await certificateOf("c.example.com");
    assert.equal(await certificateOf("a.example.com"), first);
    assert.notEqual(await certificateOf("b.example.com"), second);

    const socket = net.connect(port, "127.0.0.1");
    socket.on("error", () => {});
    socket.write("CONNECT fails.example.com:443 HTTP/1.1\r\nHost: fails.example.com:443\r\n\r\n");
    await once(socket, "close");
    assert.equal(await certificateOf("a.example.com"), first);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

test("the game's launcher icon requests get a quiet 404, not an unanswered request (#107)", async () => {
  const backend = await startBackend();
  const host = "launcher-resources.s3.amazonaws.com";

  try {
    for (const app of ["launcher", "fortnite", "default"]) {
      const response = await send({
        host: "127.0.0.1",
        port: backend.port,
        path: `http://${host}/launcher-resources/0.1_b76b28ed708e4efcbb6d0e843fcc6456/${app}/icon.png`,
        headers: { Host: host, "User-Agent": certUserAgent }
      });
      assert.equal(response.status, 404);
    }
    assert.throws(() => backend.unknownLog("3532353"), { code: "ENOENT" });
  } finally {
    backend.close();
  }
});
