import fs from "node:fs";
import path from "node:path";

const isPretty = process.env.NODE_ENV === "development" || process.env.CORE_PRETTY_JSON === "true";

// A file that doesn't parse says which one it is and what to do (Core-Launcher #34). The launcher's window shows the message's first 300
// characters, so what to do comes first and the parser's own words are cut. without: what the backend does without the file.
export class DamagedJsonError extends Error {
  constructor(file, reason, cause, without = "move it away") {
    super(`${file} is damaged and can't be read (${reason.slice(0, 45)}). Put it back from a backup (the data folder's backups folder), or ${without}. A crash or power cut can cause this`, { cause });
    this.file = file;
    this.reason = reason;
  }
}

export function readJson(file, { without } = {}) {
  const text = fs.readFileSync(file, "utf8");
  try {
    return JSON.parse(text);
  } catch (error) {
    // A zeroed file's parse error quotes the zero bytes, which a launcher's window can't show.
    throw new DamagedJsonError(file, /^[\s\0]*$/.test(text) ? "it is empty" : error.message.replace(/[\u0000-\u001f]/g, "?"), error, without);
  }
}

// For a file whose loss costs less than the errors of every request that reads it: a damaged one counts as empty, and is kept beside
// the new one, for the host to repair.
export function readJsonOrSetAside(file, lost) {
  if (!fs.existsSync(file)) return {};
  try {
    return readJson(file) ?? {};
  } catch (error) {
    if (!(error instanceof DamagedJsonError)) throw error;
    const kept = `${file}.damaged-${Date.now()}`;
    fs.renameSync(file, kept);
    console.error(`${file} is damaged (${error.reason}): ${lost}, the damaged file is kept as ${path.basename(kept)}`);
    return {};
  }
}

// Puts the new file (temp) in the place of file. Windows refuses a rename while another program (a virus scanner, a backup) has either
// open, mostly for a few milliseconds, and the player's change was then lost with an HTTP 500 (profiles/store.js saves a copy). So
// it is tried again after each of these waits, asleep, and then reports the error as before. The callers are synchronous: the waits hold
// the whole backend, so they stay short.
const renameWaitsMs = [10, 20, 40, 80];
const heldOpen = new Set(["EPERM", "EACCES", "EBUSY"]);
const sleeper = new Int32Array(new SharedArrayBuffer(4));
export function replaceFile(temp, file) {
  for (const wait of renameWaitsMs) {
    try {
      return fs.renameSync(temp, file);
    } catch (error) {
      if (!heldOpen.has(error.code)) throw error;
      Atomics.wait(sleeper, 0, 0, wait);
    }
  }
  fs.renameSync(temp, file);
}

// Flushed: the rename below survives a power cut, but data still in Windows' cache doesn't, and an empty or zeroed file is left in the old
// one's place. It costs some 1 to 3 ms on an SSD. A file written over and over that the backend can do without goes without it (flush false).
function writeTemp(file, value, flush = true) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.tmp`;
  fs.writeFileSync(temp, isPretty ? JSON.stringify(value, null, 2) : JSON.stringify(value), { flush });
  return temp;
}

export function writeJson(file, value, { flush = true } = {}) {
  replaceFile(writeTemp(file, value, flush), file);
}

// Several files that belong together ([[file, value]]): all of them are saved, or, when one can't be, none.
export function writeJsonFiles(files) {
  const temps = files.map(([file, value]) => writeTemp(file, value));
  const replaced = [];
  try {
    for (const [index, [file]] of files.entries()) {
      const old = index < files.length - 1 && fs.existsSync(file) ? fs.readFileSync(file) : null;
      replaceFile(temps[index], file);
      replaced.push([file, old]);
    }
  } catch (error) {
    for (const [file, old] of replaced) {
      if (!old) {
        fs.rmSync(file, { force: true });
        continue;
      }
      fs.writeFileSync(`${file}.tmp`, old);
      replaceFile(`${file}.tmp`, file);
    }
    throw error;
  }
}

// A state file written a moment after the last change (several changes in a row write once): snapshot() gives what to
// write. flush() writes a pending change now. A hard kill loses at most the last delayMs of changes. A write that fails (Windows
// refuses the rename while a virus scanner or a backup has the file open) is tried again: thrown from the timer it would
// end the backend for everyone.
export function createSnapshotWriter(file, snapshot, delayMs = 250, retryMs = 2000) {
  let timer = null;
  let failed = false;
  const write = () => {
    try {
      flush();
      failed = false;
    } catch (error) {
      if (!failed) console.error(`Couldn't save ${file}, trying again: ${error.message}`);
      failed = true;
      timer ??= setTimeout(write, retryMs);
      timer.unref?.();
    }
  };
  const flush = () => {
    if (!timer) return;
    clearTimeout(timer);
    timer = null;
    writeJson(file, snapshot(), { flush: false });
  };
  return {
    schedule() {
      if (timer) return;
      timer = setTimeout(write, delayMs);
      timer.unref?.();
    },
    flush
  };
}
