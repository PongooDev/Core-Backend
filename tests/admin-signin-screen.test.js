import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

// The panel's sign-in screen, run from panel.html itself with a stand-in page and server.
function panel() {
  const html = fs.readFileSync(new URL("../src/admin/panel.html", import.meta.url), "utf8").replaceAll("\r\n", "\n");
  const part = (start, end) => {
    const from = html.indexOf(start);
    const to = html.indexOf(end, from);
    assert.ok(from >= 0 && to > from, start);
    return html.slice(from, to);
  };
  const nodes = {};
  const requests = [];
  const page = vm.createContext({
    $: (id) => (nodes[id] ??= { style: {}, textContent: "", focus() {}, replaceChildren() {} }),
    fetch: (path) => (path.endsWith("/auth/me") ? Promise.resolve({ json: async () => ({}) })
      : new Promise((answer) => requests.push((status) => answer({ ok: status < 400, status, json: async () => ({ online: [], sessions: [] }) })))),
    location: { host: "core" }, pinsSeq: 0, adminRole: "manager", takePins() {}, uptime: () => "", updateAdminUserBar() {}, pinsAfterWrite() {}, setTimeout() {}
  });
  vm.runInContext(`let currentAdmin = null; const api = (path) => apiRequest(path);
    ${part("    async function apiRequest(", "    let toastTimer;")}
    ${part("    let signIns = 0;", "    function startLockoutCountdown(")}
    ${part("    async function heartbeat() {", "    /* ---------- login form")}`, page);
  return { requests, run: (code) => vm.runInContext(code, page), message: () => (nodes["login-error-banner"]?.style.display === "block" ? nodes["login-error-banner"].textContent : "") };
}

test("the open sign-in screen asks the server for nothing, so it never says the session expired", async () => {
  const { requests, run, message } = panel();
  run("showLoginScreen()");
  await run("heartbeat()");
  assert.equal(requests.length, 0);
  assert.equal(message(), "");
});

test("a request from before a sign-in can't end it, one refused after it does", async () => {
  const { requests, run, message } = panel();
  const early = run("heartbeat()");
  run("showLoginScreen(); hideLoginScreen()");
  requests[0](401);
  await early;
  assert.equal(message(), "");
  const later = run("heartbeat()");
  requests[1](401);
  await later;
  assert.equal(message(), "Session expired. Please sign in again.");
});
