import { hardwareHeader, hardwareIdValue } from "./bans.js";
import { dedicatedServerClient } from "./clients.js";

// Core's launchers from before 2.0 only offer their update, so a player's sign-in from one is refused until it is updated (owner,
// 2026-12-30; the admin panel's Require Core Launcher 2.0, settings requireNewLauncher). The launcher signs a player in with one request
// (Core-Launcher BackendAuthClient.SignInAsync: Play, the Islands page, Move profile): the password grant with the DedicatedServer
// client's id, X-Core-Hardware-Id from 1.0.74, and X-Core-Launcher-Version from 2.0. Nothing else sends the hardware id: not the game,
// its servers or CoreServerHost, so a request without it is never refused. That lets in launchers up to 1.0.73 and a PC without a
// MachineGuid too, which look like any other client.
export const launcherVersionHeader = "x-core-launcher-version";
export const minimumLauncher = "2.0.0";
export const oldLauncherText = "This launcher is too old. Press Update at the top of the launcher to get Core Launcher 2.0, then sign in again.";

const numbersOf = (version) => /^\s*v?(\d+)\.(\d+)\.(\d+)/i.exec(version)?.slice(1).map(Number);

export function isOldLauncher(req, clientId) {
  if (clientId !== dedicatedServerClient.id || !hardwareIdValue(req.get(hardwareHeader))) return false;
  const version = req.get(launcherVersionHeader);
  if (version === undefined) return true;
  const sent = numbersOf(version);
  if (!sent) return false;
  const least = numbersOf(minimumLauncher);
  const at = sent.findIndex((number, index) => number !== least[index]);
  return at >= 0 && sent[at] < least[at];
}
