import fs from "node:fs";
import path from "node:path";
import { certBuild } from "../builds/detect.js";
import { dataBuilds, dataFile } from "./read.js";

// What every start needs of every build's data, kept small: gamedata/index/<changelist>.json (tools/overlay/buildindex.mjs, which
// overlay.mjs runs) has a build's template ids (templates.js) and its athena data (athena.js) as what changed since the data build before
// it, some 12 MB where the files themselves are 700. tests/buildindex.test.js checks each against the data.
// {sources: {<file>: [bytes, line ends]}, templates: {added, removed}, athena: <change, changeBetween below>}
const indexFile = (build) => path.join(path.dirname(dataFile(certBuild, "athena")), "index", `${build}.json`);
export const templateFiles = ["items", "quests", "homebasenodes", "banners", "athena"];

// A source's size as its index has it, whichever line ends git wrote it with (LF, or CRLF: one byte more a line).
const sizeOf = (file) => fs.statSync(file, { throwIfNoEntry: false })?.size;
const isSource = (build, name, source) => {
  const size = sizeOf(dataFile(build, name));
  return source ? size === source[0] || size === source[0] + source[1] : size === undefined;
};

// A build's index, undefined when there is none. It is stale when one of the files (names) isn't the size it was made from: data
// that was just extracted or edited, which is then read itself (the next build's index still follows from this one).
export function buildIndex(build, names = templateFiles) {
  const file = indexFile(build);
  if (!fs.existsSync(file)) return undefined;
  const index = JSON.parse(fs.readFileSync(file, "utf8"));
  return { ...index, stale: !names.every((name) => isSource(build, name, index.sources[name])) };
}

export function writeBuildIndex(build, { templates, athena }) {
  const sources = {};
  for (const name of templateFiles) {
    if (!fs.existsSync(dataFile(build, name))) continue;
    const text = fs.readFileSync(dataFile(build, name), "utf8").replaceAll("\r\n", "\n");
    sources[name] = [Buffer.byteLength(text), text.split("\n").length - 1];
  }
  const file = indexFile(build);
  const text = `{\n"sources": ${JSON.stringify(sources)},\n"templates": ${JSON.stringify(templates)},\n"athena": ${JSON.stringify(athena ?? null)}\n}\n`;
  if (fs.existsSync(file) && fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n") === text) return false;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return true;
}

// Index files of builds that have no data any more.
export function removeOldIndexes() {
  const dir = path.dirname(indexFile(certBuild));
  for (const name of fs.readdirSync(dir)) if (!dataBuilds.includes(path.basename(name, ".json"))) fs.rmSync(path.join(dir, name));
}

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const inOrder = (record, keys) => Object.fromEntries(keys.map((key) => [key, record[key]]));

// The change that turns a build's data into the next one's with its keys in the same order (an answer's text follows them; a merge
// patch, patch.js, would put new ones last): undefined for none, {to} for another value, {items: {<place>: change}} for an array of the
// same length, and for an object {out: keys gone, in: new ones, at: the new ones' places when they aren't last, order: every key's place
// among the old and new ones when the old ones moved too, of: {<key>: change}}. after shares what it has in common with before (read.js
// shareWith), so what isn't the same object has changed.
export function changeBetween(before, after) {
  if (before === after) return undefined;
  if (Array.isArray(before) && Array.isArray(after) && before.length === after.length) {
    const items = {};
    after.forEach((item, place) => {
      const change = changeBetween(before[place], item);
      if (change) items[place] = change;
    });
    return { items };
  }
  if (!isObject(before) || !isObject(after)) return { to: after };
  const change = {};
  const keys = Object.keys(after);
  const gone = Object.keys(before).filter((key) => !Object.hasOwn(after, key));
  const stay = Object.keys(before).filter((key) => Object.hasOwn(after, key));
  const added = keys.filter((key) => !Object.hasOwn(before, key));
  if (gone.length) change.out = gone;
  if (added.length) change.in = inOrder(after, added);
  if (keys.some((key, place) => key !== (stay[place] ?? added[place - stay.length]))) {
    const placeOf = new Map(keys.map((key, place) => [key, place]));
    if (stay.every((key, at) => !at || placeOf.get(stay[at - 1]) < placeOf.get(key))) change.at = added.map((key) => placeOf.get(key));
    else {
      const from = new Map([...stay, ...added].map((key, place) => [key, place]));
      change.order = keys.map((key) => from.get(key));
    }
  }
  const of = {};
  for (const key of stay) {
    const inner = changeBetween(before[key], after[key]);
    if (inner) of[key] = inner;
  }
  if (Object.keys(of).length) change.of = of;
  return change;
}

// before with the change made; what didn't change is before's own object, so nothing may write to either.
export function changed(before, change) {
  if (!change) return before;
  if (Object.hasOwn(change, "to")) return change.to;
  if (change.items) return before.map((item, place) => changed(item, change.items[place]));
  const { out, in: added = {}, at, order, of } = change;
  if (!out && !at && !order) {
    const after = { ...before, ...added };
    for (const key in of) after[key] = changed(before[key], of[key]);
    return after;
  }
  const gone = new Set(out);
  let keys = Object.keys(before).filter((key) => !gone.has(key));
  const news = Object.keys(added);
  if (order) {
    const from = [...keys, ...news];
    keys = order.map((place) => from[place]);
  } else if (at) {
    const stay = keys;
    let next = 0;
    let used = 0;
    keys = Array.from({ length: stay.length + news.length }, (_, place) => (at[next] === place ? news[next++] : stay[used++]));
  } else keys.push(...news);
  const after = {};
  for (const key of keys) after[key] = Object.hasOwn(added, key) ? added[key] : of && Object.hasOwn(of, key) ? changed(before[key], of[key]) : before[key];
  return after;
}
