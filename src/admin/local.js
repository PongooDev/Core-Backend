import { sendError } from "../errors.js";
import { log } from "../log.js";
import { isForwarded } from "../network.js";
import { extractAdminToken, clearSessionCookie, isValidIp } from "./auth.js";
import { hideFromRole, ownerRole, refusal } from "./roles.js";

export const loopbackAddresses = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
export const localHostnames = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

// Host names another device may open the panel by, besides an IP address (Core-Backend #500): a NAS name, a Tailscale
// .ts.net name, a reverse proxy's domain. config adminHosts (an array or a comma list) or CORE_ADMIN_HOSTS; empty by
// default. Exact names only, no wildcards: every name listed is one the owner controls, so DNS rebinding through it
// isn't possible. They count only for connections from another address (createAdminGate): a loopback connection still
// needs a local name, so a reverse proxy on this machine can't make what it forwards count as this PC.
export function parseAdminHosts(value) {
  if (value === undefined || value === null) return [];
  const list = Array.isArray(value) ? value : typeof value === "string" ? value.split(",") : null;
  if (!list) throw new Error("adminHosts must be a list of host names");
  const hosts = [];
  for (const entry of list) {
    if (typeof entry !== "string") throw new Error("adminHosts must be a list of host names");
    const host = entry.trim().toLowerCase().replace(/\.$/, "");
    if (!host) continue;
    if (host.length > 253 || !/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/.test(host)) {
      throw new Error(`adminHosts: '${entry.trim()}' isn't a host name`);
    }
    if (!hosts.includes(host)) hosts.push(host);
  }
  return hosts;
}

// The backend's own PC: its connection, and not one a proxy here passed on for somebody else.
const fromThisPc = (req) => loopbackAddresses.has(req.socket.remoteAddress) && !isForwarded(req);

export function requireLoopback(req, res, next) {
  if (!fromThisPc(req)) {
    return sendError(res, 403, "errors.com.epicgames.common.missing_permission", "Admin is only available on this machine");
  }
  next();
}

// The panel also checks Host (against DNS rebinding) and only accepts JSON writes, which another site can't send
// without a CORS preflight that this server never approves.
export function requirePanelRequest(req, res, next) {
  if (!localHostnames.has(req.hostname?.toLowerCase())) {
    return sendError(res, 403, "errors.com.epicgames.common.missing_permission", "Open the admin panel through localhost");
  }
  if (!writeIsSafe(req)) {
    return sendError(res, 415, "errors.com.epicgames.common.unsupported_media_type", "Admin writes must be JSON");
  }
  next();
}

// A JSON body or an Authorization header: neither can come from another site without a CORS preflight.
function writeIsSafe(req) {
  return req.method === "GET" || req.method === "HEAD" || req.method === "DELETE" || Boolean(req.is("application/json"))
    || Boolean(req.headers?.authorization);
}

// A browser names the page a write came from; it must be the panel itself (same host and port), not another site.
function sameOrigin(req) {
  const origin = req.headers?.origin;
  if (!origin || req.method === "GET" || req.method === "HEAD") return true;
  try {
    return new URL(origin).host.toLowerCase() === String(req.headers.host ?? "").toLowerCase();
  } catch {
    return false;
  }
}

// What another device may reach before signing in: the panel page (to show its login screen) and the sign-in API.
const signInPaths = new Set(["GET /admin", "GET /admin/console", "POST /admin/api/auth/login", "GET /admin/api/auth/me", "POST /admin/api/auth/logout"]);

const methodOf = (req) => (req.method === "HEAD" ? "GET" : req.method);
const pathOf = (req) => `${req.baseUrl}${req.path}`.toLowerCase().replace(/\/+$/, "") || "/";
const requestKey = (req) => `${methodOf(req)} ${pathOf(req)}`;

// The role of a signed-in device (roles.js): whether it may do this, and what its answers leave out. The gate runs before
// each admin router, and a request can pass more than one.
function roleRefuses(req, res, role) {
  req.adminRole = role;
  const problem = refusal(role, methodOf(req), pathOf(req), req.body);
  if (problem) {
    sendError(res, 403, "errors.com.epicgames.common.missing_permission", problem);
    return true;
  }
  if (res.locals.adminChecked) return false;
  res.locals.adminChecked = true;
  if (role.id !== ownerRole) {
    const json = res.json.bind(res);
    res.json = (body) => json(hideFromRole(body));
  }
  // So the host can see who changed what.
  if (methodOf(req) !== "GET") {
    const what = `${req.method} ${pathOf(req).replace("/admin/api", "")}`;
    res.on("finish", () => log("AdminAuth", `'${req.adminUser.username}' (${role.name}) on another device: ${what}, ${res.statusCode}`));
  }
  return false;
}

// The admin's one gate (Core-Backend #134), in front of every /admin route. This PC is always the admin, as before
// the PR: no sign-in, Host must be a local name. Another device gets in only when the owner has switched remote admin
// on (settings remoteAdmin, off by default) with at least one admin credential, from an address a credential allows,
// by an IP address or one of the adminHosts names, and then only with a signed-in session for everything but the
// sign-in itself.
export function createAdminGate({ adminAuth, settings, adminHosts }) {
  const allowedHosts = new Set(parseAdminHosts(adminHosts));
  return function requireAdmin(req, res, next) {
    const remoteIp = req.socket.remoteAddress;
    const local = fromThisPc(req);
    const host = req.hostname?.toLowerCase() ?? "";

    if (local) {
      if (!localHostnames.has(host)) {
        return sendError(res, 403, "errors.com.epicgames.common.missing_permission", "Open the admin panel through localhost");
      }
    } else {
      const remoteOn = settings?.get?.().remoteAdmin === true && Boolean(adminAuth?.hasUsers());
      const ipHost = isValidIp(host.replace(/^\[|\]$/g, ""));
      const knownHost = localHostnames.has(host) || ipHost || allowedHosts.has(host.replace(/\.$/, ""));
      if (!remoteOn || !adminAuth.isIpPermitted(remoteIp) || !knownHost) {
        return sendError(res, 403, "errors.com.epicgames.common.missing_permission", "Admin is only available on this machine");
      }
    }

    if (!sameOrigin(req)) {
      return sendError(res, 403, "errors.com.epicgames.common.missing_permission", "Admin writes must come from the admin panel");
    }
    if (!writeIsSafe(req)) {
      return sendError(res, 415, "errors.com.epicgames.common.unsupported_media_type", "Admin writes must be JSON");
    }

    const token = extractAdminToken(req);
    const validated = token && adminAuth ? adminAuth.validateSession(token, remoteIp) : null;
    if (validated) {
      req.adminUser = validated.user;
      req.adminSession = validated.session;
    } else if (token) {
      // Signed out elsewhere, password changed, or too old: the browser's cookie is stale. Drop it.
      res.append("Set-Cookie", clearSessionCookie());
    }

    if (local) {
      req.adminUser ??= { id: "local", username: "Local", isLocal: true };
      req.adminLocal = true;
      return next();
    }
    if (signInPaths.has(requestKey(req))) return next();
    if (validated) return roleRefuses(req, res, adminAuth.roleOf(adminAuth.getUserById(validated.user.id))) ? undefined : next();
    return sendError(res, 401, "errors.com.epicgames.common.authentication.authentication_failed",
      token ? "Admin session expired or revoked" : "Admin authentication required");
  };
}
