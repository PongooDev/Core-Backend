import fs from "node:fs";
import { log } from "../log.js";
import { ownerRole } from "./roles.js";

// The first admin credential from the environment (Core-Backend #500), so a Docker host can sign in to the panel from
// another PC without `docker exec`-ing into the container to call POST /admin/api/admin-users on its loopback:
//   CORE_ADMIN_USERNAME, and CORE_ADMIN_PASSWORD or CORE_ADMIN_PASSWORD_FILE (a Docker secret's /run/secrets/<name>);
//   CORE_REMOTE_ADMIN=true switches the remoteAdmin setting on with that first credential.
// 🟡 Core's own. It runs once per start, before the backend listens, and only while the data folder has no admin
// credential at all: an existing one is never overwritten or added to, so changing the variables later does nothing
// (change credentials in the panel). CORE_REMOTE_ADMIN is applied only together with that first credential, so once the
// owner switches remote admin off in the panel it stays off. The password never reaches the log; the store's addUser
// (the route's own hashing and validation) logs only the name.
const trueValues = new Set(["1", "true", "yes", "on"]);
const falseValues = new Set(["", "0", "false", "no", "off"]);

export async function bootstrapAdmin({ adminAuth, settings, env = {} }) {
  const username = env.CORE_ADMIN_USERNAME?.trim() || "";
  const hasPassword = env.CORE_ADMIN_PASSWORD !== undefined && env.CORE_ADMIN_PASSWORD !== "";
  const passwordFile = env.CORE_ADMIN_PASSWORD_FILE?.trim() || "";
  const remoteValue = env.CORE_REMOTE_ADMIN?.trim().toLowerCase();
  const remoteAdmin = remoteValue !== undefined && trueValues.has(remoteValue);
  if (remoteValue !== undefined && !remoteAdmin && !falseValues.has(remoteValue)) {
    log("AdminAuth", `CORE_REMOTE_ADMIN '${env.CORE_REMOTE_ADMIN}' isn't true or false: ignored`);
  }
  if (!username && !hasPassword && !passwordFile && !remoteAdmin) return { created: false, reason: "not configured" };

  const skip = (reason) => {
    log("AdminAuth", `First-start admin credential not created: ${reason}`);
    return { created: false, reason };
  };
  if (!adminAuth) return skip("admin auth not configured");
  if (adminAuth.hasUsers()) {
    return skip("an admin credential already exists (it is never overwritten; manage credentials in the admin panel)");
  }
  if (!username) return skip("CORE_ADMIN_USERNAME isn't set");
  if (hasPassword && passwordFile) return skip("set CORE_ADMIN_PASSWORD or CORE_ADMIN_PASSWORD_FILE, not both");
  if (!hasPassword && !passwordFile) return skip("CORE_ADMIN_PASSWORD or CORE_ADMIN_PASSWORD_FILE isn't set");

  let password = env.CORE_ADMIN_PASSWORD;
  if (passwordFile) {
    try {
      // A secret file usually ends with a newline the password doesn't have.
      password = fs.readFileSync(passwordFile, "utf8").replace(/[\r\n]+$/, "");
    } catch (error) {
      return skip(`CORE_ADMIN_PASSWORD_FILE ${passwordFile} can't be read (${error.code ?? "error"})`);
    }
  }

  let user;
  try {
    user = await adminAuth.addUser({ username, password, role: ownerRole });
  } catch (error) {
    // addUser's messages are its validation's (accounts/password.js), which never quote the password.
    return skip(error.message);
  }
  let remote = false;
  if (remoteAdmin) {
    settings?.update?.({ remoteAdmin: true });
    remote = settings?.get?.().remoteAdmin === true;
  }
  log("AdminAuth", `First-start admin credential '${user.username}' created from CORE_ADMIN_USERNAME`
    + (remote ? "; remote admin switched on (CORE_REMOTE_ADMIN)" : "; remote admin left as it was (set CORE_REMOTE_ADMIN=true to switch it on)"));
  return { created: true, user, remoteAdmin: remote };
}
