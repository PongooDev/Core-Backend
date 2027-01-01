import { inBuild } from "../builds/context.js";
import { athenaCosmetics } from "./athena.js";
import { dataBuilds } from "./read.js";

// The emotes a cosmetic brings with it (BuiltInEmotes of UAthenaCosmeticItemDefinition): mostly an outfit's, a pickaxe's for Freezing
// Burst and a pet's for Hover-Pram Control. The client puts them on a page of their own in the emote wheel while it is worn.
// From the game data's builtInEmotes (tools/extractor), 16.20 (CL-15987165) on: its paks still have every one of the earlier builds',
// 15.30's the same for each outfit, so the data of all builds is one list. Which emotes a build has is its own data's to say
// (buildHasEmote). Read on first use.
let byCosmetic;
function builtIn() {
  if (!byCosmetic) {
    byCosmetic = new Map();
    for (const build of dataBuilds) {
      for (const [templateId, cosmetic] of inBuild(build, () => Object.entries(athenaCosmetics()))) {
        if (!cosmetic?.builtInEmotes) continue;
        const id = templateId.toLowerCase();
        byCosmetic.set(id, [...new Set([...(byCosmetic.get(id) ?? []), ...cosmetic.builtInEmotes.map((emote) => emote.toLowerCase())])]);
      }
    }
  }
  return byCosmetic;
}

// A cosmetic's built-in emotes as lower-cased template ids, [] for one without.
export const builtInEmotesOf = (templateId) => builtIn().get(String(templateId).toLowerCase()) ?? [];
let emotes;
export const isBuiltInEmote = (templateId) => (emotes ??= new Set([...builtIn().values()].flat())).has(String(templateId).toLowerCase());
export const buildHasEmote = (templateId) => Object.keys(athenaCosmetics()).some((id) => id.toLowerCase() === String(templateId).toLowerCase());
