import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { writeJson } from "../json-file.js";
import { coreCommit, coreVersion } from "../version.js";
import { dataBuilds, dataFile } from "./read.js";

// What a start gathers from every build's data (templates.js, admin/describe.js: a gigabyte of JSON for a few megabytes), kept in
// the data folder's cache/ for the next start. It is used only while every file it could depend on is the one it was: the data files
// it was made from, and all of src, so no change of the code has to be listed here. A file's change time (ctime) is part of that:
// the system sets it when the file is written, where its modified time comes with it (Core-Launcher unpacks GitHub's zip, whose
// files all have their commit's). Anything else, a cache that can't be read included, means it is gathered again, as without one.
// Set by main.js alone; the tests keep nothing.
let folder = null;
export const keepGathered = (dataDir) => (folder = dataDir ? path.join(dataDir, "cache") : null);

const src = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const codeFiles = () => fs.readdirSync(src, { recursive: true }).filter((name) => /\.(js|json)$/.test(name)).sort().map((name) => path.join(src, name));

function stampOf(names) {
  const hash = crypto.createHash("sha256").update(`${src} ${coreVersion} ${coreCommit}\n`);
  for (const file of [...codeFiles(), ...dataBuilds.flatMap((build) => names.map((name) => dataFile(build, name)))]) {
    const stat = fs.statSync(file, { throwIfNoEntry: false });
    hash.update(`${file} ${stat ? `${stat.size} ${stat.mtimeMs} ${stat.ctimeMs}` : "none"}\n`);
  }
  return hash.digest("hex");
}

// {value, keep(gathered)} for what is made of these files (names) of every build. value is read(what an earlier start kept), or
// undefined when there is none to use; read throws on one that isn't whole. keep saves what was gathered instead. The stamp is
// taken before the gathering, so a file changed during it isn't missed.
export function kept(id, names, read) {
  if (!folder) return { value: undefined, keep: () => {} };
  const file = path.join(folder, `${id}.json`);
  let stamp;
  try {
    stamp = stampOf(names);
    const saved = JSON.parse(fs.readFileSync(file, "utf8"));
    if (saved.stamp === stamp) return { value: read(saved.gathered), keep: () => {} };
  } catch {
    // None yet, or a damaged one.
  }
  return {
    value: undefined,
    keep(gathered) {
      if (!stamp) return;
      try {
        writeJson(file, { stamp, gathered });
      } catch {
        // A folder that can't be written: gathered again next time.
      }
    }
  };
}
