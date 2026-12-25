import { mock, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import { inBuild } from "../src/builds/context.js";
import { battleRoyaleBuilds, versionOf } from "../src/builds/detect.js";
import { athenaCosmetics, athenaSeasonOf } from "../src/gamedata/athena.js";
import { dataBuilds } from "../src/gamedata/read.js";
import { hasSeasonHistory, itemShopOffers, seasonHistoryStart, seasonReplayDays } from "../src/store/itemshop.js";
import { compare, daysOf, makeSeason, parseHtml, rawFile } from "../tools/itemshop/itemshop.mjs";
import { seasons } from "../tools/itemshop/rules.mjs";

// The seasons' item shop histories (src/store/itemshop*.json) and the tool that makes them (tools/itemshop).
const seasonOf = (build) => athenaSeasonOf(build)?.seasonNumber ?? 1;
const supported = [...new Set(battleRoyaleBuilds.map(seasonOf))].sort((a, b) => a - b);
const historyOf = (season) => JSON.parse(fs.readFileSync(new URL(`../src/store/itemshop${season === 1 ? "" : `-season${season}`}.json`, import.meta.url), "utf8")).days;
const rawOf = (season) => JSON.parse(fs.readFileSync(rawFile(season), "utf8"));

test("every supported build's season has its shop history, every day of it", () => {
  for (const build of battleRoyaleBuilds) assert.ok(hasSeasonHistory(seasonOf(build)), `${versionOf(build)}: no history for Season ${seasonOf(build)} (tools/itemshop)`);
  assert.deepEqual([new Date(seasonHistoryStart(14)).toISOString().slice(0, 10), seasonReplayDays(14)], ["2020-08-27", 97]);
  for (const season of supported) {
    const dates = historyOf(season).map(({ date }) => date);
    assert.deepEqual(dates, daysOf(dates[0], dates.at(-1)), `Season ${season} has consecutive days`);
    if (seasons[season]) assert.deepEqual([dates[0], dates.at(-1)], [seasons[season].start, seasons[season].end], `Season ${season} is whole`);
  }
});

// Fails for a new build whose items weren't added: node tools/itemshop/itemshop.mjs make <season> <changelist>.
test("the tool makes the seasons from 11 on from their raw lists and the newest build's data, as they are served", () => {
  for (const season of supported.filter((number) => number >= 11)) {
    const newest = dataBuilds.filter((build) => seasonOf(build) === season).at(-1);
    const { days } = makeSeason(rawOf(season), newest);
    assert.deepEqual(days, historyOf(season), `Season ${season} on CL-${newest}`);
  }
});

test("a build's new items are additions, and a served one that would go or change is named", () => {
  const day = (featured) => [{ date: "2020-01-01", featured, daily: [] }];
  assert.deepEqual(compare(day([["a", 800]]), day([["a", 800], ["b", 500]])), { added: { b: 1 }, changed: [] });
  assert.deepEqual(compare(day([["a", 800], ["b", 500]]), day([["a", 1200]])).changed, ["2020-01-01 featured a: 800 -> 1200", "2020-01-01 featured b: 500 -> gone"]);
});

test("Season 11 sells the Love & War section and 27 January's Special Offers, and Pack Leader only with Grim Fable", () => {
  const days = Object.fromEntries(historyOf(11).map((day) => [day.date, new Map(day.featured.map(([id, price]) => [id, price]))]));
  assert.equal(days["2020-01-27"].get("AthenaCharacter:cid_509_athena_commando_m_wisemaster"), 1200);
  assert.equal(days["2020-02-12"].get("AthenaGlider:glider_id_121_britebomberdeluxe"), 1200);
  assert.equal(days["2020-02-14"].get("AthenaCharacter:cid_070_athena_commando_m_cupid"), 2000);
  assert.equal(days["2020-02-18"].get("AthenaPickaxe:pickaxe_id_063_vuvuzela"), 800);
  const config = { mode: "fnbr", seasonStarts: { 11: "2019-10-15" } };
  const offers = inBuild("10082788", () => itemShopOffers(new Date("2020-02-15T12:00:00Z"), config)).BRWeeklyStorefront;
  assert.equal(offers.some(({ templateId }) => templateId === "AthenaBackpack:bid_379_redridingremix"), false);
  assert.deepEqual(offers.find(({ templateId }) => templateId === "AthenaCharacter:cid_579_athena_commando_f_redridingremix").itemGrants.map(({ templateId }) => templateId),
    ["AthenaCharacter:cid_579_athena_commando_f_redridingremix", "AthenaBackpack:bid_379_redridingremix"]);
});

test("Season 12's list pages put a set's featured offers in one tile, and the back bling listed after an outfit comes with it", () => {
  const config = { mode: "fnbr", seasonStarts: { 12: "2020-02-20" } };
  const offers = inBuild("11883027", () => itemShopOffers(new Date("2020-02-20T12:00:00Z"), config)).BRWeeklyStorefront;
  const offerOf = (templateId) => offers.find((offer) => offer.templateId === templateId);
  const jackets = ["AthenaCharacter:cid_265_athena_commando_f_animaljackets", "AthenaPickaxe:pickaxe_id_119_animaljackets", "AthenaGlider:glider_id_093_animaljackets"].map(offerOf);
  assert.ok(jackets.every((offer) => offer?.category && offer.category === jackets[0].category));
  assert.notEqual(offerOf("AthenaCharacter:cid_554_athena_commando_f_militiamascotcuddle").category, jackets[0].category);
  assert.deepEqual(jackets[0].itemGrants.map(({ templateId }) => templateId), ["AthenaCharacter:cid_265_athena_commando_f_animaljackets", "AthenaBackpack:bid_146_animaljacketsfemale"]);
});

test("the raw lists have every day of their season", () => {
  for (const season of Object.keys(seasons).filter((number) => fs.existsSync(rawFile(number)))) {
    const raw = rawOf(season);
    assert.equal(raw.season, Number(season));
    assert.deepEqual(raw.days.map(({ date }) => date), daysOf(seasons[season].start, seasons[season].end));
  }
});

test("the reader takes the wiki's tile pages and list pages", () => {
  const tile = (name, cost) => `<div class="c1-shop-wrapper"><div class="c1-item-tag-inner">Collect the Set!</div><div class="c1-shop-image"><img src="/images/thumb/X_-_Outfit_-_Fortnite.png/410px-X.png?1"></div>`
    + `<div class="c1-shop-title"><small>${name}</small></div><div class="c1-shop-tile-type"><span class="c1&#95;rarity">Epic</span> Harvesting Tool</div><div class="c1-shop-cost-box"><img src="v.png"> ${cost}</div></div>`;
  assert.deepEqual(parseHtml(`<div class="mw-parser-output"><div class="c2-shop-tab-name">Featured Items</div><span class="animated image-cycler"><span>${tile("A", "1,500")}</span><span>${tile("B", "800 <s>1,200</s>")}</span></span>${tile("C", "$4.99")}</div>`),
    { sections: [["Featured Items", [["A", "Harvesting Tool", 1500, { tile: 1, callout: "Collect the Set!" }], ["B", "Harvesting Tool", 800, { tile: 1, callout: "Collect the Set!" }], ["C", "Harvesting Tool", "$4.99", { callout: "Collect the Set!" }]]]] });
  assert.deepEqual(parseHtml(`<div class="mw-parser-output"><h2 id="Daily">Daily</h2><table><tr><td><div class="rarity-background epic"><img src="/images/thumb/Cat%27s_-_Back_Bling_-_Fortnite.png/150px-x.png?2"></div><span class="cosmetic-cell-name"><a href="/w/X" title="Cat&#039;s">Cat's</a></span></td></tr></table></div>`),
    { list: true, sections: [["Daily", [["Cat's", "Back Bling", null]]]] });
});

test("the shop asks no outside site", () => {
  // fetch and node:http(s) all connect through a net.Socket.
  const connect = mock.method(net.Socket.prototype, "connect", () => { throw new Error("the shop opened a connection"); });
  try {
    for (const season of supported) {
      const build = battleRoyaleBuilds.filter((id) => seasonOf(id) === season).at(-1);
      for (const at of [0, 1, 40]) assert.ok(inBuild(build, () => itemShopOffers(new Date(Date.parse("2026-12-01T12:00:00Z") + at * 86400000))));
    }
    assert.equal(connect.mock.callCount(), 0);
  } finally {
    connect.mock.restore();
  }
  const store = new URL("../src/store/", import.meta.url);
  const files = [...fs.readdirSync(store).filter((name) => name.endsWith(".js")).map((name) => new URL(name, store)), new URL("../src/services/fortnite/storefront.js", import.meta.url)];
  for (const file of files) {
    const code = fs.readFileSync(file, "utf8").replaceAll(/^\s*\/\/.*$/gm, "");
    assert.doesNotMatch(code, /\bfetch\(|["'](node:)?(https?|http2|net|tls)["']|["'](undici|axios|got|node-fetch)["']|tools\/itemshop/, `${file.pathname.split("/").at(-1)} requests nothing`);
  }
});

test("Season 14's days are the shop's own, whole on every build, and sell nothing a build lacks", () => {
  const config = { mode: "fnbr", seasonStarts: { 14: "2020-08-27" } };
  for (const build of battleRoyaleBuilds.filter((cl) => seasonOf(cl) === 14)) {
    const cosmetics = inBuild(build, () => athenaCosmetics());
    for (const { date } of historyOf(14)) {
      const { BRWeeklyStorefront: featured, BRDailyStorefront: daily } = inBuild(build, () => itemShopOffers(new Date(`${date}T12:00:00Z`), config));
      const label = `${versionOf(build)}, ${date}`;
      const panels = new Set(featured.map(({ category, offerId }) => category ?? offerId));
      assert.ok(panels.size >= 2 && daily.length >= 5, `${label}: ${panels.size} featured panels, ${daily.length} daily`);
      assert.equal(new Set(featured.map(({ offerId }) => offerId)).size, featured.length, `${label}: no offer twice`);
      for (const offer of [...featured, ...daily]) {
        for (const id of [offer.templateId, ...(offer.itemGrants ?? []).map(({ templateId }) => templateId)]) assert.ok(cosmetics[id], `${label}: ${id}`);
      }
    }
  }
  const shop = (date) => inBuild("14312695", () => itemShopOffers(new Date(`${date}T12:00:00Z`), config));
  assert.ok(shop("2020-09-23").BRWeeklyStorefront.some(({ templateId, price }) => templateId === "AthenaCharacter:cid_300_athena_commando_f_angel" && price === 2000));
  assert.deepEqual(shop("2020-10-01").BRDailyStorefront.length, 6);
});
