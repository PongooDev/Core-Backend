// Maintainer tool: writes gamedata/index/<changelist>.json for every data build (src/gamedata/buildindex.js), what a start needs of all of
// them. Needed after any change of a gamedata/<changelist>/ folder's items, quests, homebasenodes, banners or athena.json, or of
// src/gamedata/templates.js templateIds; overlay.mjs runs it.
//
//   node tools/overlay/buildindex.mjs
import { pathToFileURL } from "node:url";
import { certBuild } from "../../src/builds/detect.js";
import { changeBetween, removeOldIndexes, writeBuildIndex } from "../../src/gamedata/buildindex.js";
import { buildGameData, dataBuilds, shareWith } from "../../src/gamedata/read.js";
import { templateIds } from "../../src/gamedata/templates.js";

export function readTemplateIds(build, certFiles) {
  const cert = (name) => certFiles.get(name) ?? certFiles.set(name, buildGameData(certBuild, name, {})).get(name);
  const reading = templateIds(build, cert);
  let step = reading.next();
  while (!step.done) step = reading.next();
  return step.value;
}

export function writeBuildIndexes() {
  const certFiles = new Map();
  let ids = new Set();
  let athena;
  const written = [];
  for (const build of dataBuilds) {
    const ownIds = readTemplateIds(build, certFiles);
    const own = shareWith(athena, buildGameData(build, "athena", {}));
    const templates = { added: [...ownIds].filter((id) => !ids.has(id)), removed: [...ids].filter((id) => !ownIds.has(id)) };
    if (writeBuildIndex(build, { templates, athena: build === certBuild ? undefined : changeBetween(athena, own) })) written.push(build);
    ids = ownIds;
    athena = own;
  }
  removeOldIndexes();
  return written;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const written = writeBuildIndexes();
  console.log(written.length ? `gamedata/index: ${written.join(", ")}` : "gamedata/index is up to date");
}
