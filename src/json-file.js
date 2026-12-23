import fs from "node:fs";
import path from "node:path";

const isPretty = process.env.NODE_ENV === "development" || process.env.CORE_PRETTY_JSON === "true";

// A file that doesn't parse says which one it is (Core-Launcher #34): writeJson's rename survives a crash or power cut, but
// the data written just before it may not, which leaves an empty or zeroed file that stops the backend at start.
export class DamagedJsonError extends Error {
  constructor(file, reason, cause) {
    super(`${file} is damaged and can't be read (${reason}). This can happen after a crash or power cut: put it back from a backup (the data folder's backups folder) or delete it`, { cause });
    this.file = file;
    this.reason = reason;
  }
}

export function readJson(file) {
  const text = fs.readFileSync(file, "utf8");
  try {
    return JSON.parse(text);
  } catch (error) {
    // A zeroed file's parse error quotes the zero bytes, which a launcher's window can't show.
    throw new DamagedJsonError(file, /^[\s\0]*$/.test(text) ? "it is empty" : error.message.replace(/[\u0000-\u001f]/g, "?"), error);
  }
}

export function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.tmp`;
  fs.writeFileSync(temp, isPretty ? JSON.stringify(value, null, 2) : JSON.stringify(value));
  fs.renameSync(temp, file);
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
    writeJson(file, snapshot());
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
