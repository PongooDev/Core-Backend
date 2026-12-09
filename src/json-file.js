import fs from "node:fs";
import path from "node:path";

const isPretty = process.env.NODE_ENV === "development" || process.env.CORE_PRETTY_JSON === "true";

export function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

export function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.tmp`;
  fs.writeFileSync(temp, isPretty ? JSON.stringify(value, null, 2) : JSON.stringify(value));
  fs.renameSync(temp, file);
}

// A state file written a moment after the last change (several changes in a row write once): snapshot() gives what to
// write. flush() writes a pending change now. A hard kill loses at most the last delayMs of changes.
export function createSnapshotWriter(file, snapshot, delayMs = 250) {
  let timer = null;
  const flush = () => {
    if (!timer) return;
    clearTimeout(timer);
    timer = null;
    writeJson(file, snapshot());
  };
  return {
    schedule() {
      if (timer) return;
      timer = setTimeout(flush, delayMs);
      timer.unref?.();
    },
    flush
  };
}
