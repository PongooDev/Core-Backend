import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { battlePassOffers } from "../src/battlepass/season2.js";
import { inBuild } from "../src/builds/context.js";
import { athenaQuestLogin } from "../src/profiles/athena.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { storefronts } from "../src/store/catalog.js";
import { agreement } from "../src/services/eulatracking/eula.js";
import { battlePassGiftingOn } from "../src/store/gifting.js";
import { priceIn, requestCurrency } from "../src/store/regionprices.js";
import { get, startBackend, userLogin } from "./helpers.js";

const v1241 = "12905909";
const v1040 = "9380822";
const request = (query = {}, headers = {}) => ({ query, get: (name) => headers[name.toLowerCase()] });

test("12.41's Battle Bundle is 2,800 struck through from 4,700", () => {
  const bundle = inBuild(v1241, () => battlePassOffers().find((offer) => offer.battlePass === "bundle"));
  assert.deepEqual([bundle.price, bundle.regularPrice, bundle.shortDescription], [2800, 4700, "Battle pass + 25 levels!"]);
});

test("The gift offer doesn't take the bundle's place in the season's storefront", () => {
  for (const build of [v1241, "11883027"]) {
    const names = inBuild(build, () => storefronts({ items: {} }, new Date(), {}).find(({ name }) => name === "BRSeason12")
      .catalogEntries.map(({ devName }) => devName.replace("BR.Season12.", "")));
    assert.deepEqual(names, ["BattlePass.01", "BattlePass.Gift.01", "BattleBundle.01", "SingleTier.01"], build);
  }
});

test("Battle Pass gifting is on from 12.00 until the host sets it", () => {
  assert.equal(battlePassGiftingOn(v1241, {}), true);
  assert.equal(battlePassGiftingOn(v1241, { giftingBattlePass: null }), true);
  assert.equal(battlePassGiftingOn(v1241, { giftingBattlePass: false }), false);
  assert.equal(battlePassGiftingOn(v1040, {}), false, "10.40 is as before");
});

test("Real-money prices follow the player's region, or the host's currency", () => {
  assert.equal(requestCurrency(request()), "USD");
  assert.equal(requestCurrency(request({ country: "DE" })), "EUR");
  assert.equal(requestCurrency(request({}, { "accept-language": "de-DE,de;q=0.9" })), "EUR");
  assert.equal(requestCurrency(request({ locale: "en-GB" })), "GBP");
  assert.equal(requestCurrency(request({ country: "DE" }), "USD"), "USD");
  assert.deepEqual([priceIn(999, "EUR"), priceIn(999, "GBP")], [999, 799]);
});

test("Core's agreement is there in every language of the game", () => {
  const english = agreement("fn", "en").body;
  for (const locale of ["ar", "de-DE", "es-ES", "es-MX", "fr", "it", "ja", "ko", "pl", "pt-BR", "ru", "tr", "zh-CN", "zh-TW"]) {
    const { body } = agreement("fn", locale);
    assert.notEqual(body, english, locale);
    assert.equal((body.match(/^\d\. /gm) ?? []).length, 8, locale);
  }
  assert.deepEqual(["es-ES", "es-MX", "zh-TW", "xx"].map((locale) => agreement("fn", locale).locale), ["es", "es-419", "zh-Hant", "xx"]);
  assert.equal(agreement("fn", "xx").body, english);
});

test("The EULA screen is answered, in the game's language or with the host's own text", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-eula-"));
  try {
    assert.match(agreement("fn", "de-DE", dir).title, /Lizenzvertrag/);
    fs.mkdirSync(path.join(dir, "eula"));
    fs.writeFileSync(path.join(dir, "eula", "de.txt"), "Eigener Text");
    assert.equal(agreement("fn", "de", dir).body, "Eigener Text");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
  const backend = await startBackend();
  try {
    const { token } = await userLogin(backend.port, "CoreTest");
    const open = await get(backend.port, "/eulatracking/api/public/agreements/fn?locale=de", token);
    assert.equal(open.status, 200);
    assert.ok(open.body.body);
  } finally {
    await backend.close();
  }
});

test("A Season 12 locker drops the default loading screen", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-lsid-"));
  try {
    const store = createProfileStore(dir);
    const screens = (build) => inBuild(build, () => {
      const session = openSession(store, "a1200000000000000000000000000041");
      athenaQuestLogin(session);
      return Object.values(session.profile("athena").profile.items).filter((item) => /lsid_defaultbg/i.test(item.templateId)).length;
    });
    assert.equal(screens(v1040), 1, "10.40 keeps it");
    assert.equal(screens(v1241), 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
