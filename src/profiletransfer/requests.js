import crypto from "node:crypto";
import { refuse } from "./format.js";

// 🟡 Core's own: players' requests to move their profile off this backend ("retrieve") or onto it ("import"), which the host
// allows or refuses one by one (admin/profiletransfer.js). In memory only: a restart forgets them, and the player asks again.
//
// A request is its account's and holds a key only the asking launcher was given, so another sign-in to the same account
// can't use its answer. On an account without a password a sign-in proves nothing about who is asking: its request shows
// a code to the asker alone, and the host allows it by entering the code the player told them.
const states = { waiting: "waiting", allowed: "allowed", refused: "refused", expired: "expired", cancelled: "cancelled", done: "done" };
export const waitMs = 30 * 60 * 1000;
export const useMs = 10 * 60 * 1000;
const keptMs = 15 * 60 * 1000;
const refusedMs = 15 * 60 * 1000;
const windowMs = 60 * 60 * 1000;
const limits = { waiting: 50, waitingPerAddress: 5, perAccount: 6, perAddress: 20, wrongCodes: 5 };
const kinds = new Set(["retrieve", "import"]);

const digest = (value) => crypto.createHash("sha256").update(String(value)).digest();
const same = (a, b) => crypto.timingSafeEqual(digest(a), digest(b));

export function createTransferRequests({ now = () => Date.now() } = {}) {
  const requests = new Map();
  // "a:<account id>" and "i:<address>" -> when each asked within windowMs.
  const asked = new Map();
  const refusedAt = new Map();

  const end = (request, state) => {
    request.state = state;
    request.endedAt = now();
    delete request.code;
  };
  function sweep() {
    for (const [id, request] of requests) {
      if (request.endedAt ? now() - request.endedAt > keptMs : false) requests.delete(id);
      else if (!request.endedAt && !request.busy && now() >= request.expiresAt) end(request, states.expired);
    }
    for (const [key, times] of asked) if (now() - times.at(-1) > windowMs) asked.delete(key);
    for (const [accountId, at] of refusedAt) if (now() - at > refusedMs) refusedAt.delete(accountId);
  }
  const open = () => [...requests.values()].filter((request) => !request.endedAt);
  const recent = (key) => (asked.get(key) ?? []).filter((at) => now() - at < windowMs);
  const busyAnswer = () => refuse(429, "too_many", "Too many requests to move a profile. Try again later");

  return {
    // {id, key, code (null for an account whose password was checked), request}.
    create({ account, kind, address }) {
      sweep();
      if (!kinds.has(kind)) throw refuse(400, "kind_invalid", "kind is retrieve or import");
      const [byAccount, byAddress] = [`a:${account.id}`, `i:${address}`];
      if (refusedAt.has(account.id)) throw refuse(429, "refused_recently", "The host refused your last request. Talk to them, and ask again in 15 minutes");
      if (recent(byAccount).length >= limits.perAccount || recent(byAddress).length >= limits.perAddress) throw busyAnswer();
      const others = open().filter((request) => request.accountId !== account.id);
      if (others.length >= limits.waiting || others.filter((request) => request.address === address).length >= limits.waitingPerAddress) throw busyAnswer();
      // The account's own earlier request gives way: a launcher that was closed lost its key.
      for (const request of open()) if (request.accountId === account.id && !request.busy) end(request, states.cancelled);
      for (const key of [byAccount, byAddress]) asked.set(key, [...recent(key), now()]);
      const id = crypto.randomBytes(16).toString("hex");
      const key = crypto.randomBytes(32).toString("base64url");
      const proven = Boolean(account.password);
      const request = { id, key: digest(key), accountId: account.id, kind, address, proven, state: states.waiting, createdAt: now(), expiresAt: now() + waitMs,
        wrongCodes: 0, ...(proven ? {} : { code: String(crypto.randomInt(0, 1000000)).padStart(6, "0") }) };
      requests.set(id, request);
      return { id, key, code: request.code ?? null, request };
    },

    // The asker's own request, or the same refusal whatever is wrong with the id, the account or the key.
    get(id, key, accountId) {
      sweep();
      const request = requests.get(String(id));
      const right = crypto.timingSafeEqual(request?.key ?? digest(""), digest(key ?? ""));
      if (!request || !right || request.accountId !== accountId) throw refuse(404, "request_not_found", "That request isn't there any more. Ask again");
      return request;
    },

    cancel(request) {
      if (!request.endedAt && !request.busy) end(request, states.cancelled);
    },

    // The host's side.
    list() {
      sweep();
      return [...requests.values()].filter((request) => !request.endedAt).sort((a, b) => a.createdAt - b.createdAt);
    },
    allow(id, code) {
      sweep();
      const request = requests.get(String(id));
      if (request?.state !== states.waiting) throw refuse(409, "not_waiting", "That request isn't waiting any more");
      if (!request.proven && !same(String(code ?? "").replace(/\s/g, ""), request.code)) {
        request.wrongCodes += 1;
        if (request.wrongCodes >= limits.wrongCodes) end(request, states.refused);
        throw refuse(400, "code_wrong", request.endedAt ? "Wrong code too many times: the request was refused" : "That isn't the code in the player's launcher");
      }
      request.state = states.allowed;
      request.expiresAt = now() + useMs;
      delete request.code;
      return request;
    },
    refuse(id) {
      sweep();
      const request = requests.get(String(id));
      if (!request || request.endedAt || request.busy) throw refuse(409, "not_waiting", "That request isn't waiting any more");
      end(request, states.refused);
      refusedAt.set(request.accountId, now());
      return request;
    },

    // An allowed request is used once. begin() holds it for one transfer; finish(true) uses it up, finish(false) gives it back
    // (the connection broke, or the player's game was still running) for what is left of its time.
    begin(request, kind) {
      if (request.kind !== kind || request.state !== states.allowed || request.busy) {
        throw refuse(409, request.state === states.waiting ? "not_allowed_yet" : "not_usable", request.state === states.waiting
          ? "The host hasn't answered yet" : "That request can't be used any more. Ask again");
      }
      request.busy = true;
      return (used) => {
        if (!request.busy) return;
        request.busy = false;
        if (used) end(request, states.done);
      };
    }
  };
}
