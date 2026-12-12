import http from "node:http";
import tls from "node:tls";
import { bootstrapAdmin } from "./admin/bootstrap.js";
import { applyPendingRestore } from "./backup/service.js";
import { createApp, createContext } from "./app.js";
import { isLoopback } from "./network.js";
import { enableProxy } from "./proxy.js";
import { isImageHost } from "./services/content/imagehosts.js";
import { customShowdownImages } from "./tournaments/showdown.js";
import { enableStomp } from "./stomp/service.js";
import { enableTls } from "./tls/service.js";
import { enableXmpp } from "./xmpp/service.js";

export async function createServer(config) {
  // A restore the admin panel staged (backup/service.js) goes in before any store reads the data folder.
  if (config.dataDir) await applyPendingRestore(config.dataDir);
  const context = createContext(config);
  // The first admin credential from CORE_ADMIN_USERNAME and its password (admin/bootstrap.js, Core-Backend #500), before
  // anyone can reach the panel. main.js passes the process environment; tests pass their own.
  if (config.env) await bootstrapAdmin({ adminAuth: context.adminAuth, settings: context.settings, env: config.env });
  context.backups?.start();
  const server = http.createServer(createApp(config, context));
  // Idle keep-alive connections stay open until the client closes them (Core-Backend #467). The game's libcurl (7.55)
  // keeps its connections with no idle limit and can't resend a POST it already sent. Node's default 5-second timeout
  // came due while the event loop was busy (10.40's first catalog, about 9 seconds) and, once the loop ran again, closed
  // sockets with a request already waiting on them: the client read a reset (libcurl error 56) and failed QueryProfile
  // with mcpprofilegroup.connection_failure. Other machines' connections are still dropped when remote access goes off.
  server.keepAliveTimeout = 0;
  // Picture hosts (Core-Backend #260; the tournaments' too, #336) are tunnelled to the real site; every other CONNECT is
  // the backend's own.
  await enableProxy(server, (target) => isImageHost(target, context.settings?.get?.() ?? {}, config, customShowdownImages(context.tournaments)));
  enableXmpp(server, context.xmpp);
  enableStomp(server, context.stomp, context.matchmaker);
  // https on the same port (Core-Backend #377): after enableXmpp, so a TLS connection's decrypted stream is told apart
  // the same way.
  if (context.tls) enableTls(server, context.tls);
  // After enableXmpp and enableTls, which take over "connection" to tell TLS, XMPP and HTTP apart: this one runs first.
  guardConnections(server, context.network);
  server.network = context.network;
  server.vivox = context.vivox;
  server.tls = context.tls;
  return server;
}

// Only this PC gets in unless remote access is on (network.js), whatever the backend listens on. When it is turned off,
// other machines' open connections (HTTP keep-alive, XMPP, STOMP) are closed too. The HTTPS proxy's tunnels come back
// through "connection" as TLS sockets; their TCP connection was already let in.
function guardConnections(server, network) {
  const open = new Set();
  server.prependListener("connection", (socket) => {
    if (socket instanceof tls.TLSSocket) return;
    if (!network.allows(socket.remoteAddress)) {
      socket.destroy();
      return;
    }
    if (!isLoopback(socket.remoteAddress)) {
      open.add(socket);
      socket.once("close", () => open.delete(socket));
    }
  });
  network.onChange((settings) => {
    if (settings.remoteAccess) return;
    for (const socket of open) socket.destroy();
    open.clear();
  });
}
