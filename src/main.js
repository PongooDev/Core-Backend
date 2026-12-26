import { loadConfig } from "./config.js";
import { prepareTemplateIndex } from "./admin/describe.js";
import { keepGathered } from "./gamedata/kept.js";
import { prepareGameData } from "./gamedata/prepare.js";
import { describeHost, listen } from "./listen.js";
import { log } from "./log.js";
import { startQosPingServer } from "./matchmaking/qos.js";
import { createServer } from "./server.js";
import { tlsStatusLine } from "./tls/service.js";
import { defaultSipPort } from "./vivox/service.js";

process.title = "Core Backend | .gg/coreuni";

let config;
try {
  config = loadConfig();
} catch (error) {
  log("Core", error.message);
  process.exit(2);
}

let server;
try {
  server = await createServer({ ...config, env: process.env });
} catch (error) {
  // Node's own exit for a throw here is 1 too; this says what it was on one line a launcher can show (Core-Launcher #34).
  log("Core", `Couldn't start: ${error.message}`);
  console.error(error.stack?.split("\n").slice(1).join("\n") ?? "");
  process.exit(1);
}
const { network } = server;

let port;
try {
  port = await listen(server, network, config.port);
} catch (error) {
  log("Core", error.code === "EADDRINUSE" ? `Port ${config.port} is already in use` : error.message);
  process.exit(1);
}

log("Core", `Listening on port ${port}`);
// The local https certificate (tls/service.js, Core-Backend #377): made on the first start, kept after.
log("Core", tlsStatusLine(await server.tls.ready(), port));
// The answer to the game's QoS region pings (matchmaking/qos.js, Core-Backend #123), where the backend listens.
const qosPing = config.qosPingPort ? await startQosPingServer(network, config.qosPingPort) : null;
network.qosPing = { port: qosPing?.port ?? null };
if (qosPing?.port) log("Core", `Answering the game's region pings on UDP port ${qosPing.port} (admin panel: Matchmaking, Auto Region)`);
// Fortnite's own Vivox voice chat (5.10 and later) against Core's emulator (vivox/service.js): its SIP server, UDP and
// TCP config vivoxSipPort (5060; 0 for none), where the backend listens.
const vivoxPort = config.vivoxSipPort ?? defaultSipPort;
const vivoxSip = vivoxPort ? await server.vivox.start(vivoxPort) : null;
if (vivoxSip?.port) log("Core", `Vivox voice chat for 5.10 and later: SIP on UDP and TCP port ${vivoxSip.port} (admin panel: Settings, Gameplay, Voice chat (Vivox))`);
log("Core", `Admin panel: http://127.0.0.1:${port}/admin`);
log("Core", "Made by Core. Help, news and other players: https://discord.gg/coreuni");
const { remoteAccess, publicAddress } = network.settings();
log("Core", remoteAccess
  ? `Remote access is on: listening on ${describeHost(network.bindAddress())}, friends can connect${publicAddress ? ` (public address ${publicAddress})` : ""}`
  : "Remote access is off: only this PC can connect (turn it on in the admin panel to play with friends)");
// What every build's game data has, which the first profile sent needs (gamedata/templates.js, Core-Backend #417): read
// now, a build at a time, so a game that logs in right after the launcher started the backend isn't kept waiting. Then
// every build's athena data, which the first locker set up reads (gamedata/athena.js prepareAthenaData, Core-Backend #467), and the
// item names and builds the admin panel shows (admin/describe.js prepareTemplateIndex, Core-Backend #580).
// What couldn't be read is read again by the first request that needs it.
const notPrepared = (error) => log("Core", `Reading every build's game data at start failed: ${error.message}`);
keepGathered(config.dataDir);
prepareGameData().catch(notPrepared).then(prepareTemplateIndex).catch(notPrepared);

// Every write is a temp file plus rename, so a hard kill is safe too; this just closes sockets politely.
function shutdown(signal) {
  log("Core", `${signal} received, shutting down`);
  qosPing?.close();
  server.vivox?.close();
  server.close(() => process.exit(0));
  server.closeAllConnections();
  setTimeout(() => process.exit(0), 2000).unref();
}

for (const signal of ["SIGINT", "SIGTERM", "SIGBREAK"]) process.on(signal, () => shutdown(signal));
