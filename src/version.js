import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Core's own identity, read once at startup: package.json's version and the checkout's HEAD commit. The admin panel's
// Dashboard and /core/api/status carry both, so a running backend says which code it is; a launcher install that lost its
// package.json, or a release zip without .git, answers what it has (null) instead of failing (CoreV2 #344's backend log,
// and #488's report, whose screenshot came from a backend 28 minutes older than the fix it was already asking about).
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function packageVersion() {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version ?? null;
  } catch {
    return null;
  }
}

// A worktree's .git is a file naming the real one ("gitdir: ..."); a release has none.
function gitDirectory() {
  const dotGit = path.join(root, ".git");
  if (!fs.statSync(dotGit).isFile()) return dotGit;
  const pointer = fs.readFileSync(dotGit, "utf8").trim();
  return pointer.startsWith("gitdir:") ? path.resolve(root, pointer.slice("gitdir:".length).trim()) : null;
}

// A worktree's own git directory holds only its HEAD; the branches and packed-refs are in the main one, which its
// commondir file names (relative to the worktree's directory).
function commonDirectory(git) {
  try {
    return path.resolve(git, fs.readFileSync(path.join(git, "commondir"), "utf8").trim());
  } catch {
    return git;
  }
}

function headCommit() {
  try {
    const git = gitDirectory();
    if (!git) return null;
    const head = fs.readFileSync(path.join(git, "HEAD"), "utf8").trim();
    const ref = head.startsWith("ref: ") ? head.slice(5) : null;
    let hash = head;
    if (ref) {
      const common = commonDirectory(git);
      try {
        hash = fs.readFileSync(path.join(common, ref), "utf8");
      } catch {
        // A packed ref (git gc): "<hash> <ref>" among packed-refs' lines.
        hash = fs.readFileSync(path.join(common, "packed-refs"), "utf8").split("\n")
          .find((line) => line.endsWith(` ${ref}`))?.split(" ")[0] ?? "";
      }
    }
    hash = hash.trim();
    return /^[0-9a-f]{7,40}$/i.test(hash) ? hash.slice(0, 7) : null;
  } catch {
    return null;
  }
}

export const coreVersion = packageVersion();
export const coreCommit = headCommit();
