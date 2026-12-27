import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { battlePassOffers } from "../src/battlepass/season2.js";
import { inBuild } from "../src/builds/context.js";
import { agreement, eulaLanguage } from "../src/services/eulatracking/eula.js";
import { priceIn, requestCountry, requestCurrency } from "../src/store/regionprices.js";
import { get, startBackend, userLogin } from "./helpers.js";

const v1241 = "12905909";
const request = (query = {}, headers = {}) => ({ query, get: (name) => headers[name.toLowerCase()] });

test("12.41's Battle Bundle is 2,800 struck through from 4,700", () => {
  const bundle = inBuild(v1241, () => battlePassOffers().find((offer) => offer.battlePass === "bundle"));
  assert.deepEqual([bundle.price, bundle.regularPrice, bundle.shortDescription], [2800, 4700, "Battle pass + 25 tiers!"]);
});

test("Real-money prices follow the player's region, or the host's currency", () => {
  assert.equal(requestCurrency(request()), "USD");
  assert.equal(requestCurrency(request({ country: "DE" })), "EUR");
  assert.equal(requestCurrency(request({}, { "accept-language": "de-DE,de;q=0.9" })), "EUR");
  assert.equal(requestCurrency(request({ locale: "en-GB" })), "GBP");
  assert.equal(requestCurrency(request({ country: "DE" }), "USD"), "USD");
  // The country Core gives an account (services/account/public.js) leaves the language's currency.
  assert.equal(requestCurrency(request({ country: "US", locale: "de" })), "EUR");
  assert.equal(requestCurrency(request({ country: "US", locale: "en" })), "USD");
  assert.deepEqual([request(), request({ locale: "de" }), request({}, { "accept-language": "en-GB" }), request({ locale: "ko-KR" }), request({ locale: "es-419" })].map(requestCountry),
    ["US", "DE", "GB", "US", "US"]);
  assert.deepEqual([priceIn(999, "EUR"), priceIn(999, "GBP")], [999, 799]);
});

test("The EULA routes serve the host's own agreement, in the game's language, and 204 without one", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-eula-"));
  try {
    assert.equal(agreement("fn", "de-DE", dir), null);
    assert.equal(agreement("fn", "de-DE", null), null);
    fs.mkdirSync(path.join(dir, "eula"));
    fs.writeFileSync(path.join(dir, "eula", "en.txt"), "Host terms\n\nBe nice.");
    fs.writeFileSync(path.join(dir, "eula", "de.txt"), "Eigene Bedingungen\n\nSei nett.");
    assert.deepEqual([agreement("fn", "de-DE", dir).title, agreement("fn", "de-DE", dir).locale], ["Eigene Bedingungen", "de"]);
    assert.equal(agreement("fn", "fr", dir).title, "Host terms");
    assert.deepEqual(["es-ES", "es-MX", "zh-TW", "../x", "xx"].map(eulaLanguage), ["es", "es-419", "zh-Hant", "en", "xx"]);
    assert.equal(agreement("fn", "../de", dir).locale, "en");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
  const backend = await startBackend();
  try {
    const { token } = await userLogin(backend.port, "CoreTest");
    assert.equal((await get(backend.port, "/eulatracking/api/public/agreements/fn?locale=de", token)).status, 204);
    assert.equal((await get(backend.port, "/eulatracking/api/shared/agreements/fn?locale=de", token)).status, 204);
    fs.mkdirSync(path.join(backend.dataDir, "eula"));
    fs.writeFileSync(path.join(backend.dataDir, "eula", "en.txt"), "Host terms\n\nBe nice.");
    const open = await get(backend.port, "/eulatracking/api/public/agreements/fn?locale=de", token);
    assert.deepEqual([open.status, open.body.title, open.body.locale], [200, "Host terms", "en"]);
  } finally {
    await backend.close();
  }
});
