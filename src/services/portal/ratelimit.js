import net from "node:net";
import { isLoopbackAddress } from "../../accounts/password.js";
import { sendError } from "../../errors.js";
import { isForwarded, normalizeAddress, requestAddress } from "../../network.js";

// The address a limit counts: the connection's own, or behind a proxy the one the proxy wrote (network.js). A proxy or
// tunnel on this PC is known by its X-Forwarded-For, X-Real-IP or Forwarded with "Behind a reverse proxy" off too: the
// last address in it that isn't this PC's, as those before it are the client's to write. The other two
// count only when X-Forwarded-For names nobody; a proxy that passes on a visitor's own headers is the host's to set up.
const namedIn = (value) => (typeof value === "string"
  ? value.split(",").map((entry) => normalizeAddress(entry.trim().replace(/^(\d+(?:\.\d+){3}):\d+$/, "$1"))).findLast((entry) => net.isIP(entry) && !isLoopbackAddress(entry)) : undefined);

export function getClientIp(req) {
  const address = requestAddress(req) || req.ip || "";
  if (!isLoopbackAddress(address)) return address;
  return namedIn(req.headers?.["x-forwarded-for"]) ?? namedIn(req.headers?.["x-real-ip"])
    ?? namedIn(req.headers?.forwarded?.split(",").map((part) => /\bfor="?\[?([^\]";]*)/i.exec(part)?.[1] ?? "").join(",")) ?? address;
}

// This PC isn't limited; what a proxy on it passed on is.
const isExempt = (req, ip) => isLoopbackAddress(ip) && !isForwarded(req);

/**
 * Creates an in-memory sliding window rate limiter for Express routes.
 * Loopback/localhost addresses are completely exempt from rate limiting.
 */
export function createRateLimiter({
  windowMs = 60 * 1000,
  max = 30,
  message = "Too many requests from this IP address. Please wait a few minutes before trying again.",
  errorCode = "errors.com.epicgames.common.throttled"
} = {}) {
  const store = new Map();

  // Periodic sweep of expired buckets every 5 minutes (unref so it doesn't prevent Node exit)
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [ip, entry] of store.entries()) {
      if (now >= entry.resetAt) {
        store.delete(ip);
      }
    }
  }, 5 * 60 * 1000);
  timer.unref?.();

  return function rateLimitMiddleware(req, res, next) {
    const ip = getClientIp(req);
    if (isExempt(req, ip)) {
      return next();
    }

    const now = Date.now();
    let record = store.get(ip);
    if (!record || now >= record.resetAt) {
      record = { count: 1, resetAt: now + windowMs };
      store.set(ip, record);
      return next();
    }

    record.count += 1;
    if (record.count > max) {
      const retryAfter = Math.ceil((record.resetAt - now) / 1000);
      res.set("Retry-After", String(retryAfter));
      return sendError(res, 429, errorCode, message);
    }

    next();
  };
}

/**
 * In-memory failed attempt tracker for authentication routes.
 * Loops back addresses are exempt.
 */
export function createFailureTracker({ windowMs = 5 * 60 * 1000, maxFailures = 10 } = {}) {
  const store = new Map();

  const timer = setInterval(() => {
    const now = Date.now();
    for (const [ip, entry] of store.entries()) {
      if (now >= entry.resetAt) {
        store.delete(ip);
      }
    }
  }, 5 * 60 * 1000);
  timer.unref?.();

  return {
    isBlocked(req) {
      const ip = getClientIp(req);
      if (isExempt(req, ip)) return false;
      const record = store.get(ip);
      if (!record) return false;
      if (Date.now() >= record.resetAt) {
        store.delete(ip);
        return false;
      }
      return record.failures >= maxFailures;
    },

    recordFailure(req) {
      const ip = getClientIp(req);
      if (isExempt(req, ip)) return;
      const now = Date.now();
      let record = store.get(ip);
      if (!record || now >= record.resetAt) {
        record = { failures: 1, resetAt: now + windowMs };
        store.set(ip, record);
      } else {
        record.failures += 1;
      }
    },

    clear(req) {
      const ip = getClientIp(req);
      store.delete(ip);
    }
  };
}
