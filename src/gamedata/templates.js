import { currentBuild } from "../builds/context.js";
import { certBuild } from "../builds/detect.js";
import { athenaCosmetics } from "./athena.js";
import { buildIndex, templateFiles } from "./buildindex.js";
import { buildHasEmote, isBuiltInEmote } from "./builtinemotes.js";
import { offersUnreleasedPlot } from "./creativeplots.js";
import { activeBuild, buildGameData, dataBuilds, overlay } from "./read.js";

// Creative's island templates a build's paks have (profiles/creative.js; the extractor writes no CreativePlot items):
// 7.00's (CL-4629139) Temperate_Medium, from 7.10 (CL-4667333) Arctic_Medium and TheBlock_Season7, and from 7.20
// (CL-4727874) Arctic_Competitive_Medium1 (Frosty Fortress), from 8.20 (CL-5625478) 8.10's Sandbar_Large and Volcano_Large
// and 8.11's BlackGlass_Medium, from 8.30 (CL-5793395) Tropical_Medium and Military_Medium (Rivers Edge), and from 9.00
// (CL-6337466) FlatGrass_Large (Meadow), from 9.20 (CL-6822798) Desert_Large (Canyon), and from 10.10 (CL-7955722) the
// Island Select's IceLake_Large, Desert_Large_02 (Wasteland), Volcano_Large_02 (Caldera), Kevin_Large and FlatGrid_Large, and
// from 10.20 (CL-8456527) Pandora_Large (Arid Island), and from 11.00 (CL-9562734) TheHub_01 (The Hub) and FlatGrass_LargeV2
// (Shoreline Island), and from 12.00 (CL-11556442) SandBar_LargeV2, Escape_Large, Shark_Large, TheHub_FlatGrid and
// TheHub_FloatingIsland, and from 13.30 (CL-13884634) Arena_Large_01 and from 13.40 (CL-14113327) Arena_Large_02, and from 15.50
// (CL-15526472) FlatGrid_Giant, Oasis_Giant, FlatGridBetaThermometer_XL, TheHub_FlatGrid_02 and TheHub_FloatingIsland_02, so an
// earlier client isn't sent the islands an account was given on a later build. 16.00's (CL-15685441) paks have
// FlatGrid_Giant_BetaThermometerV2 in place of FlatGridBetaThermometer_XL: an island of that type stays the account's, unsent there. 16.10's (CL-15913292)
// have the same, with the Thermometer 2.0 island off the list.
const creativePlotTemplates = (build) => [...(Number(build) >= 4629139 ? ["CreativePlot:temperate_medium"] : []),
  ...(Number(build) >= 4667333 ? ["CreativePlot:arctic_medium", "CreativePlot:theblock_season7"] : []),
  ...(Number(build) >= 4727874 ? ["CreativePlot:arctic_competitive_medium1"] : []),
  ...(Number(build) >= 5625478 ? ["CreativePlot:sandbar_large", "CreativePlot:volcano_large", "CreativePlot:blackglass_medium"] : []),
  ...(Number(build) >= 5793395 ? ["CreativePlot:tropical_medium", "CreativePlot:military_medium"] : []),
  ...(Number(build) >= 6337466 ? ["CreativePlot:flatgrass_large"] : []),
  ...(Number(build) >= 6822798 ? ["CreativePlot:desert_large"] : []),
  ...(Number(build) >= 7955722 ? ["CreativePlot:icelake_large", "CreativePlot:desert_large_02", "CreativePlot:volcano_large_02", "CreativePlot:kevin_large", "CreativePlot:flatgrid_large"] : []),
  ...(Number(build) >= 8456527 ? ["CreativePlot:pandora_large"] : []),
  ...(Number(build) >= 9562734 ? ["CreativePlot:thehub_01", "CreativePlot:flatgrass_largev2"] : []),
  ...(Number(build) >= 11556442 ? ["CreativePlot:sandbar_largev2", "CreativePlot:escape_large", "CreativePlot:shark_large",
    "CreativePlot:thehub_flatgrid", "CreativePlot:thehub_floatingisland"] : []),
  ...(Number(build) >= 13884634 ? ["CreativePlot:arena_large_01"] : []),
  ...(Number(build) >= 14113327 ? ["CreativePlot:arena_large_02"] : []),
  ...(Number(build) >= 15526472 ? ["CreativePlot:flatgrid_giant", "CreativePlot:oasis_giant", "CreativePlot:thehub_flatgrid_02",
    "CreativePlot:thehub_floatingisland_02"] : []),
  ...(Number(build) >= 15526472 && Number(build) < 15685441 ? ["CreativePlot:flatgridbetathermometer_xl"] : []),
  ...(Number(build) >= 15685441 ? ["CreativePlot:flatgrid_giant_betathermometerv2"] : [])];

// Every island type some build's Island Select or profile gives.
const releasedPlots = new Set([...creativePlotTemplates(Infinity), "CreativePlot:flatgridbetathermometer_xl"].map((id) => id.toLowerCase()));

// Template ids a build's client still loads under an id of its own: its DefaultGame.ini's PrimaryAssetIdRedirects (the
// asset manager's Old to New, at load). 7.30 (CL-4834550) renames Jumpshot and Triple Threat (the basketball outfits of
// 4.4) to CID_136_Athena_Commando_M_StreetBasketball and CID_137_Athena_Commando_F_StreetBasketball and redirects their
// old ids, so an account's outfit bought on an earlier build is the same outfit there: it isn't hidden from 7.30 (its
// data has only the new ids) and the full locker doesn't give the new ids beside it (profiles/athena.js lockerCosmetics).
export const assetIdRedirects = [
  { firstBuild: 4834550, from: "AthenaCharacter:cid_136_athena_commando_m_basketball", to: "AthenaCharacter:cid_136_athena_commando_m_streetbasketball" },
  { firstBuild: 4834550, from: "AthenaCharacter:cid_137_athena_commando_f_basketball", to: "AthenaCharacter:cid_137_athena_commando_f_streetbasketball" }
];
const redirectsOf = (build) => assetIdRedirects.filter(({ firstBuild }) => Number(build) >= firstBuild);
// Whether an id is a redirect's new one, which the build's client also loads under the old id.
export const isRedirectTarget = (templateId, build = activeBuild()) =>
  redirectsOf(build).some(({ to }) => to.toLowerCase() === String(templateId).toLowerCase());

// The keys of the object at field (the file itself without one) in a build's data: Cert's, with the build's merge patch
// (gamedata/patch.js, patchOf(name)) applied to the keys alone, which is all templateIds needs and much less work than the whole file.
function keysOf(cert, patchOf, name, field) {
  const at = (data) => (field && data != null ? data[field] : data);
  const keys = new Set(Object.keys(at(cert(name)) ?? {}));
  const patch = at(patchOf(name));
  if (patch === null) return new Set();
  for (const [key, value] of Object.entries(patch ?? {})) {
    if (value === null) keys.delete(key);
    else keys.add(key);
  }
  return keys;
}

// The Battle Royale quests every player is given on the builds that have them, with no schedule, bundle or season (profiles/athena.js
// settleCreativePlaytime, settleDiscoverableQuests), so any account that later plays an older build still holds them.
const everyPlayersQuest = /^(quest_br_creative_playtimetracker_|athenaquest_cb_(wood|stone)_|athenaquest_aa|athenaquest_df_(bb|ls))[0-9]+$/;

// The template ids a build's data has: items, quests, skill tree nodes, banners and Battle Royale's cosmetics, lower-cased;
// not the cosmetics its data never persists (11.11's built-in emotes, profiles/athena.js). cert(name) is Cert's file, read once for every
// build. Yields after each file read, so prepareForeignTemplates can let requests in between. What the build's index is made of
// (buildindex.js), so a change here needs them made again (tools/overlay/buildindex.mjs).
export function* templateIds(build, cert) {
  // Each file read once: athena.json, megabytes from Chapter 2 on, is asked four times.
  const patches = new Map();
  const patchOf = (name) => {
    if (!patches.has(name)) patches.set(name, overlay(build, name));
    return patches.get(name);
  };
  const keys = (name, field) => [...keysOf(cert, patchOf, name, field)];
  for (const name of templateFiles) {
    patchOf(name);
    yield;
  }
  const cosmetics = patchOf("athena")?.cosmetics ?? {};
  return new Set([
    ...keys("items"),
    ...keys("quests").map((id) => `Quest:${id}`),
    ...keys("homebasenodes", "nodes").map((id) => `HomebaseNode:${id}`),
    ...keys("banners", "icons").map((row) => `HomebaseBannerIcon:${row}`),
    ...keys("banners", "colors").map((row) => `HomebaseBannerColor:${row}`),
    ...keys("athena", "cosmetics").filter((id) => !cosmetics[id]?.neverPersisted),
    // The style tokens athena holds once earned (profiles/variants.js holdVariantToken, Core-Backend #516).
    ...keys("athena", "variantTokens"),
    // 12.20's Spy Games faction items (profiles/playerperks.js, Core-Backend #518).
    ...keys("athena", "playerPerks"),
    ...keys("athena", "quests").filter((id) => everyPlayersQuest.test(id)).map((id) => `Quest:${id}`)
  ].map((id) => id.toLowerCase()));
}
// Those its data doesn't list: its Creative islands and the old ids its client redirects.
const otherTemplateIds = (build) => [...creativePlotTemplates(build), ...redirectsOf(build).map(({ from }) => from)].map((id) => id.toLowerCase());

// Accounts are shared by every build, so a profile can hold an item granted on a build whose data has a template
// another build's lacks. That build's client would load it without a definition (the Cert client only logs "Failed to
// find ItemDefinition for AccountItem with Template %s!", FortAccountItem.cpp:573 in sub_5CA460, and keeps a null
// definition), so what is sent to it leaves such items out (src/profiles/changes.js) while the profile keeps them.
// Templates no build has (Core's own, tests') are never hidden. Nothing to do with one data build.
//
// A table of them: ids is each id's number, and has a build's bit for each number, set when its data has that id (some 90 builds share
// most of their ids, so a set for each would be tens of megabytes).
export function templateTable() {
  const ids = new Map();
  const has = new Map();
  return {
    ids,
    has,
    add(build, own) {
      for (const id of own) if (!ids.has(id)) ids.set(id, ids.size);
      const bits = Buffer.alloc((ids.size >> 3) + 1);
      for (const id of own) bits[ids.get(id) >> 3] |= 1 << (ids.get(id) & 7);
      has.set(build, bits);
    },
    // Whether another build has it and this one hasn't.
    isForeign(build, id) {
      const number = ids.get(id);
      const bits = has.get(build);
      return number !== undefined && bits !== undefined && !(bits[number >> 3] & (1 << (number & 7)));
    }
  };
}

// The first profile sent needs every data build's ids, and reading them from the data takes seconds (50 data builds by 8.30). Made on
// first use, that held the backend's one thread for about 8 s on a tester's PC: the game gave up on its first
// QueryProfile, so its first login after the launcher started the backend failed with "Unable to connect to Fortnite
// servers" and the next one worked (Core-Backend #417). prepareForeignTemplates() reads them once the backend listens, a build per event loop turn;
// whatever is left when a profile is sent first is read then. They come from the builds' indexes (buildindex.js); a build whose index
// doesn't match its data is read itself, a file per turn.
const table = templateTable();
let allRead = false;
let certFiles = new Map();
const certFile = (name) => {
  if (!certFiles.has(name)) certFiles.set(name, buildGameData(certBuild, name, {}));
  return certFiles.get(name);
};

// The ids of the last build whose index was read, which the next one's changes.
let indexed = new Set();
let noIndex = false;

function* readTemplateIds() {
  if (dataBuilds.length > 1) {
    for (const build of dataBuilds) {
      if (table.has.has(build)) continue;
      const index = noIndex ? undefined : buildIndex(build, templateFiles);
      noIndex = !index;
      for (const id of index?.templates.removed ?? []) indexed.delete(id);
      for (const id of index?.templates.added ?? []) indexed.add(id);
      const ids = index && !index.stale ? indexed : yield* templateIds(build, certFile);
      table.add(build, [...ids, ...otherTemplateIds(build)]);
      yield;
    }
  }
  allRead = true;
  certFiles = new Map();
  indexed = undefined;
}
// One build more. A file that can't be read throws here, to whoever asked; a generator that threw is finished, so the next
// call goes on with a new one, from the build that failed.
let reading;
function readOn() {
  reading ??= readTemplateIds();
  try {
    if (reading.next().done && !allRead) throw new Error("The builds' template ids were not all read");
  } catch (error) {
    reading = undefined;
    throw error;
  }
}

export async function prepareForeignTemplates() {
  while (!allRead) {
    readOn();
    await new Promise((resolve) => setImmediate(resolve));
  }
}

// Every build's template ids together, lower-cased (after prepareForeignTemplates(), or read here): what a profile moved in
// from another backend may hold (profiletransfer/format.js). Asked with has().
export function everyTemplateId() {
  while (!allRead) readOn();
  return table.ids;
}

// Templates no build's data has that only a later client knows: 12.00's (CL-11556442) locker item
// (profiles/cosmeticlocker.js), which only 12.00's profile reads (the stat loadouts).
const coreTemplates = [{ templateId: "cosmeticlocker:cosmeticlocker_athena", firstBuild: 11556442 }];

// Whether the requesting build lacks a template another build has. builtInEmotes: the profile's coreBuiltInEmotes
// (profiles/athena.js), the outfits' built-in emotes to send although the build's data never persists them.
export function isForeignTemplate(templateId, builtInEmotes) {
  const id = String(templateId).toLowerCase();
  if (builtInEmotes && Object.hasOwn(builtInEmotes, id) && isBuiltInEmote(id)) return !buildHasEmote(id);
  // An island no build lists is only sent while the host's switch offers it on this build (gamedata/creativeplots.js); with the
  // switch off the account keeps it, and what was built on it.
  if (id.startsWith("creativeplot:") && !releasedPlots.has(id)) return !offersUnreleasedPlot(id);
  // 14.00's (CL-14211474) item class (profiles/seasons.js grantAccessToken); no build's data lists its items.
  if (id.startsWith("itemaccesstoken:")) return !(Number(currentBuild()) >= 14211474);
  const core = coreTemplates.find((entry) => entry.templateId === id);
  if (core) return !(Number(currentBuild()) >= core.firstBuild);
  while (!allRead) readOn();
  return table.isForeign(activeBuild(), id);
}
