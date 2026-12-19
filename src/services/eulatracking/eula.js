import fs from "node:fs";
import path from "node:path";

// The agreement the lobby's legal screen reads ("Legal notices", EULA tab; Core-Backend #575). Epic's answer was Epic's
// EULA, which Core doesn't serve; a host may put its own text in <data>/eula/<language>.txt (or en.txt), the first line
// its title. Without one the routes answer 204 (no agreement) as before.
// 🟡 The answer's fields are Epic's eulatracking document as Core understands it, not read from a client.

// The game's languages: "de-DE" is de, a Spanish outside Spain es-419, Taiwan's Chinese zh-Hant. Only a bare language tag
// reaches the file name.
export function eulaLanguage(locale) {
  const [first, ...rest] = String(locale ?? "").split(/[-_]/);
  const language = first.toLowerCase();
  const tags = rest.map((tag) => tag.toLowerCase());
  if (language === "zh") return tags.some((tag) => ["hant", "tw", "hk", "mo"].includes(tag)) ? "zh-Hant" : "zh-Hans";
  if (language === "es") return tags.length && !tags.includes("es") ? "es-419" : "es";
  if (language === "pt") return "pt-BR";
  return /^[a-z]{2,3}$/.test(language) ? language : "en";
}

const read = (file) => {
  try {
    return fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").trim();
  } catch {
    return "";
  }
};

// The host's agreement in the request's language, or null when the host has none.
export function agreement(key, locale, dataDir) {
  if (!dataDir) return null;
  const asked = eulaLanguage(locale);
  const language = [asked, "en"].find((candidate) => read(path.join(dataDir, "eula", `${candidate}.txt`)));
  if (!language) return null;
  const body = read(path.join(dataDir, "eula", `${language}.txt`));
  const [title] = body.split("\n");
  const stamp = "2020-01-01T00:00:00.000Z";
  return { key, version: 1, revision: 1, title, body, locale: language, createdTimestamp: stamp,
    lastModifiedTimestamp: stamp, status: "ACTIVE", description: title, custom: false, bodyFormat: "PLAIN" };
}
