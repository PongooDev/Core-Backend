import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// The agreement the lobby's legal screen reads ("Legal notices", EULA tab). The texts are Core's own (texts/<language>.txt,
// the first line the title), for a free private server: not Epic's EULA, which is Epic's text. A host's own
// <data>/eula/<language>.txt (or en.txt) is served instead.
// 🟡 The route and the answer's fields are Epic's eulatracking document as Core understands it, not read from a client.
const textsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "texts");

// The game's languages among the texts: "de-DE" is de, a Spanish outside Spain es-419, Taiwan's Chinese zh-Hant.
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

export function agreement(key, locale, dataDir) {
  const language = eulaLanguage(locale);
  const bundled = read(path.join(textsDir, `${language}.txt`)) || read(path.join(textsDir, "en.txt"));
  const own = dataDir ? read(path.join(dataDir, "eula", `${language}.txt`)) || read(path.join(dataDir, "eula", "en.txt")) : "";
  const [title] = bundled.split("\n");
  const stamp = "2020-01-01T00:00:00.000Z";
  return { key, version: 1, revision: 1, title, body: own || bundled, locale: language, createdTimestamp: stamp,
    lastModifiedTimestamp: stamp, status: "ACTIVE", description: title, custom: false, bodyFormat: "PLAIN" };
}
