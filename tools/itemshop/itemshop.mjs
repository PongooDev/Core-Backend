// Maintainer tool: a season's item shop history (src/store/itemshop-season<N>.json), in two steps. Core never asks the wiki
// for anything while it runs, and a new build of a season whose raw list is committed doesn't either.
//
//   node tools/itemshop/itemshop.mjs read <season> [--cache <folder>]
//     A new season, once: reads the Fortnite Wiki's Item Shop History page of each of the season's days (rules.mjs seasons)
//     into raw/season<N>.json: every item each page lists, matched to a build or not. Pages are kept in the cache folder (the
//     system's temp folder without one), so a run that was cut off goes on where it stopped; delete a page there to read it again.
//
//   node tools/itemshop/itemshop.mjs make <season> <changelist> [--check] [--reprice]
//     Every new build: matches the raw list to the season's builds' data in gamedata/ up to that build and writes
//     src/store/itemshop-season<N>.json, offline. Prints the items it added and those waiting for a later build. --check
//     writes nothing and exits with 1 if the file would change. An item or price already served is never changed: the run
//     stops and names it (a build that renames a cosmetic needs a line in rules.mjs names). --reprice lets prices change,
//     never an offer go, for a corrected rule of what an item costs that no page gives a price of: make the later seasons after
//     it, each season keeps the earlier ones' prices.
//
// The rest of a new season is in src/store/itemshop.js: seasonHistories, anchoredSeasons, and its comment.
//
// A raw list is one line per section: [<section>, [[<name>, <type>, <price>, {tile, callout}], ...]]. The price is V-Bucks (a
// number), the page's own text for real money, or null on the list pages (28 January 2020 on), which give none. Items of one
// cycling tile have the same {tile}. A day whose shop changed has a shop for each of its pages (Part 1, Part 2).
//
// The wiki's robots.txt keeps programs off its API and ?action= pages, so this reads the ordinary pages, one every few
// seconds. A cached <page>.wiki file (the wikitext earlier bring-ups saved) is read too.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { versionOf } from "../../src/builds/detect.js";
import { buildGameData, dataBuilds } from "../../src/gamedata/read.js";
import { defaultPriceFor, epicBundleData, epicBundles } from "../../src/store/itemshop.js";
import { banners, bundles, comesWith, dailySections, featuredSections, names, prices, seasons, types, unsoldSections } from "./rules.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
export const rawFile = (season) => path.join(here, "raw", `season${season}.json`);
const storeFile = (season) => path.join(here, "..", "..", "src", "store", `itemshop-season${season}.json`);
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

// ---- read: the wiki's pages

const site = "https://fortnite.weirdgloop.org/w/";
const userAgent = "itemshop-history-reader/1.0";
const pauseMs = 2500;
const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const ordinal = (n) => `${n}${(n > 10 && n < 14) ? "th" : { 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th"}`;

export function daysOf(start, end) {
  const days = [];
  for (let at = Date.parse(`${start}T00:00:00Z`); at <= Date.parse(`${end}T00:00:00Z`); at += 86400000) days.push(new Date(at).toISOString().slice(0, 10));
  return days;
}

const pageOf = (date) => {
  const day = new Date(`${date}T00:00:00Z`);
  return `Item Shop History/${months[day.getUTCMonth()]} ${ordinal(day.getUTCDate())} ${day.getUTCFullYear()}`;
};

// A page's {wiki} or {html}, or null if the wiki has none (kept as an empty file).
async function readPage(page, cache) {
  const file = path.join(cache, page.replaceAll(/[/ ]/g, "_"));
  for (const form of ["wiki", "html"]) {
    if (!fs.existsSync(`${file}.${form}`)) continue;
    const text = fs.readFileSync(`${file}.${form}`, "utf8");
    return text.trim() ? { [form]: text } : null;
  }
  await new Promise((done) => setTimeout(done, pauseMs));
  const answer = await fetch(site + page.replaceAll(" ", "_"), { headers: { "User-Agent": userAgent }, signal: AbortSignal.timeout(60000) });
  if (!answer.ok && answer.status !== 404) throw new Error(`${page}: HTTP ${answer.status}`);
  const html = answer.ok ? await answer.text() : "";
  fs.writeFileSync(`${file}.html`, html);
  return html ? { html } : null;
}

const entities = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " ", apos: "'" };
const decode = (text) => text.replaceAll(/&(#x?[0-9a-f]+|[a-z]+);/gi, (all, code) => code[0] !== "#" ? entities[code.toLowerCase()] ?? all
  : String.fromCodePoint(/^#x/i.test(code) ? parseInt(code.slice(2), 16) : Number(code.slice(1))));
const clean = (text) => decode(String(text ?? "").replaceAll(/<[^>]*>/g, "")).replaceAll(/\s+/g, " ").trim();

const imageType = (image) => /-\s*([^-]+?)\s*-\s*Fortnite\s*\.(png|jpe?g|webp)$/i.exec(image)?.[1] ?? "";
const imageName = (image) => image.split(" - ")[0].replace(/ \((Featured|Daily)\)$/, "");
// A discounted tile's text is its price, then the old one.
const priceOf = (cost) => /^[\d,]+( [\d,]+)?$/.test(cost) ? Number(cost.split(" ")[0].replaceAll(",", "")) : cost || null;

const entryOf = ({ name, link, image = "", type, cost, callout, tile }) => {
  const extra = { ...(tile ? { tile } : {}), ...(clean(callout) ? { callout: clean(callout) } : {}) };
  const entry = [clean(name) || clean(link) || clean(imageName(image)), clean(type) || clean(imageType(image)), priceOf(clean(cost))];
  return Object.keys(extra).length ? [...entry, extra] : entry;
};

const shopOf = (sections, list) => ({ ...(list ? { list } : {}), sections: sections.filter(([, items]) => items.length) });

// The rendered page: the tiles' form (c1-shop-wrapper tiles, the cycling ones in an image-cycler) or the list form
// (rarity-background pictures with their cosmetic-cell-name).
export function parseHtml(html) {
  const sections = [];
  const stack = [];
  const voids = new Set(["img", "br", "hr", "input", "meta", "link", "wbr", "source"]);
  let tiles = 0;
  let list = false;
  let item = null;
  const inside = (name) => stack.some((element) => element.classes.includes(name));
  const ended = ({ tag, classes, text }) => {
    // {{ShopTabC1}}, {{ShopTabC2}} and ==...==.
    if ((classes.includes("s2-c-name") && inside("c1-shop-tab-box")) || classes.includes("c2-shop-tab-name") || tag === "h2") sections.push([clean(text), []]);
    if (!item) return;
    if (classes.includes("c1-shop-title")) item.name = text;
    if (classes.includes("c1_rarity")) item.rarity = text;
    if (classes.includes("c1-shop-tile-type")) item.type = clean(text).slice(clean(item.rarity).length).trim();
    if (classes.includes("c1-shop-cost-box")) item.cost = text;
    if (classes.includes("c1-item-tag-inner")) item.callout ??= text;
    if (classes.includes("c1-shop-wrapper") || classes.includes("cosmetic-cell-name")) {
      sections.at(-1)?.[1].push(entryOf(item));
      item = null;
    }
  };
  const body = html.slice(html.lastIndexOf("<", html.indexOf("mw-parser-output")));
  for (const [, skipped, close, tag, attributes, text] of body.matchAll(/(<!--[\s\S]*?-->|<(?:script|style)\b[\s\S]*?<\/(?:script|style)>)|<(\/?)([a-z][a-z0-9]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>|([^<]+)/gi)) {
    if (skipped) continue;
    if (text !== undefined) {
      for (const element of stack) element.text += text;
      continue;
    }
    const name = tag.toLowerCase();
    if (close) {
      const at = stack.findLastIndex((element) => element.tag === name);
      if (at >= 0) while (stack.length > at) ended(stack.pop());
      if (!stack.length) break;
      continue;
    }
    const attribute = (key) => decode(new RegExp(`\\s${key}="([^"]*)"`, "i").exec(attributes)?.[1] ?? "");
    const classes = attribute("class").split(/\s+/);
    if (name === "img" && item && !item.image && (inside("c1-shop-image") || inside("rarity-background"))) {
      item.image = decodeURIComponent(attribute("src").replace(/\?.*$/, "").replace(/\/\d+px-[^/]*$/, "").split("/").at(-1)).replaceAll("_", " ");
    }
    if (name === "a" && item && !item.link && inside("cosmetic-cell-name")) item.link = attribute("title").replace(/ \(page does not exist\)$/, "");
    if (voids.has(name) || attributes.endsWith("/")) continue;
    if (classes.includes("image-cycler")) tiles += 1;
    if (classes.includes("c1-shop-wrapper")) item = { tile: inside("image-cycler") ? tiles : 0 };
    if (classes.includes("rarity-background")) {
      item = {};
      list = true;
    }
    stack.push({ tag: name, classes, text: "" });
  }
  return shopOf(sections, list);
}

// The same from wikitext: {{C1 Shop Tile|...}} under {{ShopTabC1|...}}, or {{Item Shop History|...}} under ==...==.
export function parseWikitext(source) {
  const text = source.replaceAll(/<!--[\s\S]*?-->/g, "");
  const templates = (body, name) => {
    const found = [];
    for (let at = body.indexOf(`{{${name}`); at >= 0; at = body.indexOf(`{{${name}`, at + 2)) {
      let depth = 0;
      let end = at;
      do {
        if (body.startsWith("{{", end)) depth += 1;
        else if (body.startsWith("}}", end)) depth -= 1;
        else end -= 1;
        end += 2;
      } while (depth && end < body.length);
      found.push({ at, end, text: body.slice(at, end) });
    }
    return found;
  };
  const fields = (template) => Object.fromEntries(template.slice(2, -2).split(/\|(?![^[\]]*\]\])(?![^{}]*\}\})/).slice(1).filter((part) => part.includes("="))
    .map((part) => [part.slice(0, part.indexOf("=")).trim(), part.slice(part.indexOf("=") + 1).trim()]));
  const list = !text.includes("{{C1 Shop Tile") && text.includes("{{Item Shop History");
  const heads = [...text.matchAll(list ? /^==([^=]+)==\s*$/gm : /\{\{ShopTabC[12]\|([^}]*)\}\}/g)];
  let tiles = 0;
  return shopOf(heads.map((head, i) => {
    const body = text.slice(head.index + head[0].length, heads[i + 1]?.index);
    if (list) return [clean(head[1]), templates(body, "Item Shop History").map((template) => {
      const { Filename: image, Name: name } = fields(template.text);
      return entryOf({ image, name: /^\[\[([^|\]]+)/.exec(name ?? "")?.[1] });
    })];
    const cyclers = templates(body, "ImageCycler").map((cycler) => ({ ...cycler, tile: (tiles += 1) }));
    return [clean(head[1]), templates(body, "C1 Shop Tile").map((template) =>
      entryOf({ ...fields(template.text), tile: cyclers.find(({ at, end }) => at < template.at && template.at < end)?.tile }))];
  }), list);
}

export async function readSeason(season, cache) {
  fs.mkdirSync(cache, { recursive: true });
  const days = [];
  for (const date of daysOf(seasons[season].start, seasons[season].end)) {
    const page = pageOf(date);
    const pages = [[undefined, await readPage(page, cache)]];
    // A day whose shop changed has no page of its own, but one for each shop.
    for (let part = 1; !pages[0][1] && part <= 4; part++) {
      const found = await readPage(`${page} - Part ${part}`, cache);
      if (!found && part > 1) break;
      pages.push([part, found]);
    }
    const shops = pages.filter(([, found]) => found).map(([part, found]) => ({ ...(part ? { part } : {}), ...(found.wiki ? parseWikitext(found.wiki) : parseHtml(found.html)) }));
    if (!shops.length) console.warn(`${date}: the wiki has no page`);
    for (const shop of shops) if (!shop.sections.length) console.warn(`${date}: nothing read from its page`);
    days.push({ date, shops });
  }
  return { season: Number(season), source: "Fortnite Wiki, Item Shop History (fortnite.weirdgloop.org), CC BY-SA: what each day's page lists", days };
}

const rawText = (raw) => `{\n "season": ${raw.season},\n "source": ${JSON.stringify(raw.source)},\n "days": [\n${raw.days.map(({ date, shops }) =>
  `  {"date": "${date}", "shops": [${shops.map(({ sections, ...shop }) => `{${Object.entries(shop).map(([key, value]) => `"${key}": ${value}, `).join("")}"sections": [\n${
    sections.map((section) => `   ${JSON.stringify(section)}`).join(",\n")}]}`).join(", ")}]}`).join(",\n")}\n ]\n}\n`;

// ---- make: the season's history

const athenaOf = (build) => buildGameData(build, "athena", {});

// An emote never matches an emoticon, spray or toy of the same name: they share AthenaDance.
const typeOf = (templateId) => {
  const [type, id] = templateId.split(":");
  if (type !== "AthenaDance") return type;
  return /^emoji_/i.test(id) ? "AthenaEmoji" : /^spid_/i.test(id) ? "AthenaSpray" : /^toy_/i.test(id) ? "AthenaToy" : type;
};

// Epic's bundles by the pages' names for them, for a season that sells them (rules.mjs seasons): "Galaxy Pack", "Loserfruit Bundle".
const bundleKey = (name) => String(name).trim().toLowerCase().replace(/ bundle$/, "");
const epicBundleNamed = ([name, type]) => (type === "Item Shop Bundle" ? Object.entries(epicBundles).find(([, { title }]) => bundleKey(title) === bundleKey(name)) : undefined);

export function makeSeason(raw, build) {
  const { updates = {}, entries = {}, epicBundles: sellsBundles, specialOffers, outfitsWith = {}, gearOf = {}, ownBackBlings = [], pricesLast, sets: ownSets = {}, corrected = [] } = seasons[raw.season];
  // Newest first: the build's own names, then the earlier ones' back through the season before. Only the season's builds'
  // cosmetics can be sold.
  const own = {};
  const byName = new Map();
  for (const changelist of dataBuilds.filter((id) => Number(id) <= Number(build)).reverse()) {
    const { season, cosmetics = {} } = athenaOf(changelist);
    if ((season?.seasonNumber ?? 1) < raw.season - 1) break;
    if (season?.seasonNumber === raw.season) for (const [id, cosmetic] of Object.entries(cosmetics)) own[id] ??= cosmetic;
    const found = new Map();
    for (const [id, cosmetic] of Object.entries(cosmetics)) {
      const name = cosmetic?.name?.trim();
      if (!name) continue;
      for (const key of [`${typeOf(id)}|${name}`, `${typeOf(id)}|${name.toLowerCase()}`]) if (!found.has(key)) found.set(key, id);
    }
    for (const [key, id] of found) if (!byName.has(key) && own[id]) byName.set(key, id);
  }
  // "(Back Bling)" in the name wins over the page's type (Captain America's shield, which it types Pickaxe).
  const typeNamed = ([name, type]) => (/\(Back Bling\)$/.test(name) ? "Back Bling" : type);
  const match = ([name, type]) => {
    const bundle = bundles[`${type}|${name}`] ?? bundles[`*|${name}`];
    if (bundle) return own[bundle] ? bundle : undefined;
    const prefix = types[typeNamed([name, type])];
    const bare = name.replace(/\s*\((Outfit|Wrap|Emote|Glider|Harvesting Tool|Pickaxe|Back Bling|Contrail|Music|Lobby Music|Spray|Toy)\)$/, "");
    return [names[`${prefix}|${bare}`], byName.get(`${prefix}|${bare}`), byName.get(`${prefix}|${bare.toLowerCase()}`)].find((id) => own[id]);
  };

  const earlierPrice = {};
  for (let season = 2; season < raw.season; season++) {
    for (const day of readJson(storeFile(season)).days) for (const [id, price, extra] of [...day.featured, ...day.daily]) if (price > 0 && !extra?.bundle) earlierPrice[id] = price;
  }
  // A cosmetic's set (the Cosmetics.Set.* tag the extractor writes as set), from the newest data that has one: a later
  // build's tag names the same set (12.10's FalseEvolution is Tek's, Terra's and their gear's).
  const setOf = { ...ownSets };
  for (const changelist of [...dataBuilds].reverse()) {
    for (const [id, cosmetic] of Object.entries(athenaOf(changelist).cosmetics ?? {})) if (cosmetic?.set) setOf[id] ??= cosmetic.set;
  }
  const seasonPrice = {};
  const waiting = new Map();
  let listed = 0;

  const unread = new Set();
  const offers = (shop, sections, isFeatured) => {
    const out = [];
    const bundlesIn = new Set();
    let previous, pushed;
    for (const [section, all] of shop.sections) {
      if (![...featuredSections, ...dailySections, ...unsoldSections].includes(section)) unread.add(section);
      if (!sections.includes(section)) continue;
      // A featured section's cycling tiles come first, then its single ones it hasn't cycled.
      const key = ([name, type]) => `${name}|${type}`;
      const cycled = all.filter((item) => item[3]?.tile);
      const cycledKeys = new Set(cycled.map(key));
      const items = isFeatured ? [...cycled, ...all.filter((item) => !item[3]?.tile && !cycledKeys.has(key(item)))] : all;
      for (const item of items) {
        const [name, type, cost, { tile, callout } = {}] = item;
        if (!shop.list && !(cost > 0)) continue;
        // The client's own Special Offers section (src/store/itemshop.js specialOffersBuild).
        const special = isFeatured && specialOffers && section === "Special Offers" ? { special: true } : {};
        const [bundleId, bundle] = (sellsBundles && epicBundleNamed(item)) || [];
        if (bundle && bundle.firstBuild <= Number(build) && bundle.items.every((itemId) => own[itemId])) {
          listed += 1;
          previous = item;
          out.push([bundle.items[0], bundle.price, { bundle: bundleId, ...special }]);
          continue;
        }
        const id = match(item);
        // What came with outfits (or back blings) of the day, which Season 6's pages list after them: each offer's, never one of its own.
        const holders = (gearOf[id] ?? []).length ? out.filter(([holder, , extra]) => gearOf[id].includes(holder) && !extra?.bundle) : [];
        if (holders.length) {
          for (const holder of holders) holder[2] = { ...holder[2], with: [...(holder[2]?.with ?? []), id] };
          previous = item;
          continue;
        }
        // A back bling the list pages name beside its outfit came with it; only one the season sold on its own is an offer.
        // The one right after an outfit is that outfit's (Tek, then its Teknical Glow): the offer grants it too, unless an
        // earlier season sold it on its own (Verge's neighbour Sun Sprout, Signature Sniper's Banner Shield): then it isn't
        // the outfit's, and src/store/itemshop.js would give it with the outfit on every season (listedBackBlings).
        if (shop.list && types[typeNamed(item)] === "AthenaBackpack" && !seasonPrice[id] && !(cost > 0) && !ownBackBlings.includes(id)) {
          const outfit = out.at(-1);
          if (id && !earlierPrice[id] && outfit?.[0].startsWith("AthenaCharacter:") && pushed === previous && previous[1] === "Outfit" && !outfit[2]?.backBling) outfit[2] = { ...outfit[2], backBling: id };
          previous = item;
          continue;
        }
        previous = item;
        listed += 1;
        if (!id) {
          const label = `${name} (${type || "no type"})`;
          waiting.set(label, (waiting.get(label) ?? 0) + 1);
          continue;
        }
        const outfitWith = comesWith[id] && out.find(([outfitId]) => outfitId === comesWith[id]);
        if (outfitWith) {
          outfitWith[2] = { ...outfitWith[2], with: [...(outfitWith[2]?.with ?? []), id] };
          continue;
        }
        if (bundles[`*|${name}`]) {
          if (bundlesIn.has(id)) continue;
          bundlesIn.add(id);
        }
        const price = pricesLast ? earlierPrice[id] ?? prices[id] ?? cost ?? seasonPrice[id] ?? defaultPriceFor(own[id])
          : cost ?? seasonPrice[id] ?? earlierPrice[id] ?? prices[id] ?? defaultPriceFor(own[id]);
        seasonPrice[id] = price;
        const extra = isFeatured ? { ...(tile ? { tile } : {}), ...(banners[callout] ? { banner: banners[callout] } : {}), ...special } : {};
        const along = (outfitsWith[id] ?? []).filter((itemId) => own[itemId]);
        if (along.length) extra.with = along;
        out.push(Object.keys(extra).length ? [id, price, extra] : [id, price]);
        pushed = item;
      }
    }
    // The list pages (28 January 2020 on) show no tiles. Epic's catalog put every featured entry in a panel (categories
    // ["Panel NN"], fortnitepy's store.py reads its number), and the client shows the entries of one category as one cycling
    // tile (12.00's UAthenaItemShopSection_Storefront 0xFFFF80089332E7D0 adds an offer whose categories[0] matches a tile's
    // to that tile): the cosmetics of one set were one tile, as the season's tiled pages show. Those share a tile here.
    if (shop.list && isFeatured && !out.some(([, , extra]) => extra?.tile)) {
      const sets = new Map();
      for (const [id, , extra] of out) if (setOf[id] && !extra?.bundle) sets.set(setOf[id], (sets.get(setOf[id]) ?? 0) + 1);
      const tiles = new Map();
      for (const entry of out) {
        const set = setOf[entry[0]];
        if (!(sets.get(set) > 1) || entry[2]?.bundle) continue;
        if (!tiles.has(set)) tiles.set(set, tiles.size + 1);
        entry[2] = { tile: tiles.get(set), ...entry[2] };
      }
    }
    return out;
  };
  const sides = (shop) => ({ featured: offers(shop, featuredSections, true), daily: offers(shop, dailySections, false) });
  const days = raw.days.map(({ date, shops }) => {
    // A day with several shops shows its first, the one at UTC midnight (rules.mjs corrected: its second).
    const day = { date, ...(shops.length ? sides(shops[corrected.includes(date) ? 1 : 0]) : { featured: [], daily: [] }) };
    day.featured.unshift(...(entries[date] ?? []).filter(([id]) => own[id]));
    if (updates[date] && updates[date] <= Number(build)) day.update = { firstBuild: updates[date], ...sides(shops[1]) };
    return day;
  });
  return { days, waiting, listed, unread: [...unread], nameOf: (id) => own[id]?.name?.trim() ?? id };
}

const offersOf = (days) => new Map(days.flatMap((day) => [day, day.update ?? {}].flatMap((shop, i) => ["featured", "daily"].flatMap((part) =>
  (shop[part] ?? []).map(([id, price, extra]) => [`${day.date}${i ? " (update)" : ""} ${part} ${id}${extra?.bundle ? ` ${extra.bundle}` : ""}`, { id, price }])))));

// The bundles a raw list names (a type or name with "bundle", not the Battle Pass's) that neither src/store/epicbundles.json
// (the admin panel's Epic bundles, store/itemshop.js epicBundles) nor its notListed has, by title without " Bundle".
export function unlistedBundles(raw) {
  const known = new Set([...Object.values(epicBundles).map(({ title }) => bundleKey(title)), ...Object.keys(epicBundleData.notListed).map(bundleKey)]);
  const named = raw.days.flatMap(({ shops }) => shops.flatMap(({ sections }) => sections.flatMap(([, items]) => items)))
    .filter(([name, type]) => /bundle/i.test(`${name} ${type}`) && !/battle pass/i.test(type)).map(([name]) => name);
  return [...new Set(named)].filter((name) => !known.has(bundleKey(name)));
}

// What a new history adds to the served one, and what it would take from it or change.
export function compare(served, made) {
  const before = offersOf(served ?? []);
  const after = offersOf(made);
  const added = {};
  for (const [key, { id }] of after) if (!before.has(key)) added[id] = (added[id] ?? 0) + 1;
  const changed = [...before].filter(([key, { price }]) => after.get(key)?.price !== price).map(([key, { price }]) => `${key}: ${price} -> ${after.get(key)?.price ?? "gone"}`);
  return { added, changed };
}

function make(season, build, { check, reprice }) {
  if (season < 11) throw new Error("Seasons 1 to 10 are finished; earlier scripts made their histories, with choices this one doesn't know");
  if (!dataBuilds.includes(build)) throw new Error(`gamedata/${build} doesn't exist: make the build's data first (tools/overlay)`);
  const buildSeason = athenaOf(build).season?.seasonNumber ?? 1;
  if (buildSeason !== Number(season)) throw new Error(`CL-${build} is Season ${buildSeason}'s`);
  const raw = readJson(rawFile(season));
  const old = fs.existsSync(storeFile(season)) ? fs.readFileSync(storeFile(season), "utf8") : null;
  const served = old && JSON.parse(old);
  const { days, waiting, listed, unread, nameOf } = makeSeason(raw, build);
  const { added, changed } = compare(served?.days, days);
  const offers = Object.values(added).reduce((sum, n) => sum + n, 0);

  console.log(`Added (${offers} offers):${Object.entries(added).map(([id, n]) => `\n  ${nameOf(id)} x${n}  ${id}`).join("") || " none"}`);
  console.log(`Not in CL-${build}'s data (${waiting.size}; a later build's, or a bundle or the like):${[...waiting].sort((a, b) => b[1] - a[1]).map(([name, n]) => `\n  ${name} x${n}`).join("")}`);
  if (unread.length) console.log(`Sections rules.mjs doesn't sell from: ${unread.join(", ")}`);
  const bundles = unlistedBundles(raw);
  if (bundles.length) console.log(`Bundles src/store/epicbundles.json lacks (add each, or put it in notListed): ${bundles.join(", ")}`);
  const empty = days.filter(({ featured, daily }) => !featured.length && !daily.length).map(({ date }) => date);
  if (empty.length) console.log(`Days with nothing to sell yet: ${empty.join(", ")}`);
  const missing = raw.days.filter(({ shops }) => !shops.length).map(({ date }) => date);
  if (missing.length) console.log(`Days the wiki has no page of: ${missing.join(", ")}`);
  console.log(`${listed - [...waiting.values()].reduce((sum, n) => sum + n, 0)} of the ${listed} offers the pages list, ${days.length} days`);
  if (changed.some((line) => !reprice || line.endsWith("-> gone"))) {
    console.error(`\nThese offers are served now and would change; nothing was written:\n  ${changed.join("\n  ")}`);
    process.exitCode = 1;
    return;
  }
  if (changed.length) console.log(`\nRepriced (${changed.length}):\n  ${changed.join("\n  ")}`);
  const note = `${versionOf(build) ?? "the build"} (CL-${build})`;
  const source = !served ? `Made by tools/itemshop from tools/itemshop/raw/season${season}.json (the Fortnite Wiki's Item Shop History pages), matched to ${note}'s data.`
    : offers ? `${served.source} ${note} added ${offers} offers (tools/itemshop).` : served.source;
  const eol = old?.includes("\r\n") ? "\r\n" : "\n";
  const text = JSON.stringify({ source, days }, null, 1).replaceAll("\n", eol) + eol;
  if (text === old) {
    console.log(`itemshop-season${season}.json is up to date`);
  } else if (check) {
    console.error(`itemshop-season${season}.json would change`);
    process.exitCode = 1;
  } else {
    fs.writeFileSync(storeFile(season), text);
    console.log(`wrote src/store/itemshop-season${season}.json`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [step, season, ...rest] = process.argv.slice(2);
  const cacheAt = rest.indexOf("--cache");
  if (step === "read" && seasons[season]) {
    const raw = await readSeason(season, cacheAt >= 0 ? rest[cacheAt + 1] : path.join(os.tmpdir(), "itemshop-history"));
    fs.mkdirSync(path.dirname(rawFile(season)), { recursive: true });
    fs.writeFileSync(rawFile(season), rawText(raw));
    const items = raw.days.flatMap(({ shops }) => shops.flatMap(({ sections }) => sections.flatMap(([, list]) => list)));
    console.log(`${raw.days.length} days, ${items.length} items in tools/itemshop/raw/season${season}.json`);
  } else if (step === "make" && seasons[season] && /^\d+$/.test(rest[0] ?? "")) {
    make(season, rest[0], { check: rest.includes("--check"), reprice: rest.includes("--reprice") });
  } else {
    console.error("usage: node tools/itemshop/itemshop.mjs read <season> [--cache <folder>]\n       node tools/itemshop/itemshop.mjs make <season> <changelist> [--check] [--reprice]\n(a new season's dates go in rules.mjs first)");
    process.exitCode = 1;
  }
}
