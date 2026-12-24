import crypto from "node:crypto";
import { currentBuild } from "../builds/context.js";
import { perBuild } from "../gamedata/read.js";

// The collection book's layout (CollectionBook/Data/CollectionBookData) and its pages as the client reads them.
//
// The client builds the book from the page items in the two book profiles, not from profile0: UFortCollectionBookManager
// (sub_4706C0) lists every UFortCollectionBookPage item of collection_book_people0 / collection_book_schematics0, and a
// page row (CollectionBookPages) only gets a page object, its category entry and its XP when its profile holds exactly
// one item CollectionBookPage:<row> (sub_478D70). A page item's attributes are UFortCollectionBookPage's: sectionStates
// (FFortCollectionBookSectionState {section, state}) and state (EFortCollectionBookState Active, Completed, Claimed),
// read by name (ProcessAttributeChange sub_483940); a section with no entry is Active (sub_4795B0).
// A slot's item is the page profile's item whose template is one of the slot's AllowedItems and, for survivors, whose
// personality is one of the slot's AllowedWorkerPersonalities (sub_472B20).
export const bookData = perBuild((read) => {
  // From 4.5 (CL 4159770): recipes, what researching or recruiting a slot's item costs (a slot's purchase names its row),
  // and unslotCost, what taking an item back out costs. Earlier builds have neither.
  const { pages = {}, sections = {}, slots = {}, weights = {}, rarityFactor = [], levels = [], recipes = {}, unslotCost = [] } = read("collectionbook", {});
  const slotsOf = new Map();
  for (const [slotId, slot] of Object.entries(slots)) {
    for (const templateId of slot.items) {
      const key = templateId.toLowerCase();
      if (!slotsOf.has(key)) slotsOf.set(key, []);
      slotsOf.get(key).push(slotId);
    }
  }
  const pageOfSlot = new Map();
  const sectionOfSlot = new Map();
  for (const [id, page] of Object.entries(pages)) {
    for (const sectionId of page.sections) {
      for (const slotId of sections[sectionId]?.slots ?? []) {
        pageOfSlot.set(slotId, id);
        sectionOfSlot.set(slotId, sectionId);
      }
    }
  }
  return {
    pages, sections, slots, weights, rarityFactor, levels, recipes, unslotCost, slotsOf, pageOfSlot, sectionOfSlot,
    bookProfiles: [...new Set(Object.values(pages).map((page) => page.profile))],
    pageIds: new Map(Object.keys(pages).map((id) => [id.toLowerCase(), id]))
  };
});

export const bookProfiles = () => bookData().bookProfiles;

export const pageId = (name) => bookData().pageIds.get(String(name ?? "").replace(/^CollectionBookPage:/i, "").toLowerCase());
export const isBookPage = (name) => Boolean(pageId(name));
export const pageTemplateId = (id) => `CollectionBookPage:${id}`;
const isPageItem = (item) => item.templateId.toLowerCase().startsWith("collectionbookpage:");

// The slot an item goes in: the first whose allowed items hold its template and whose personalities, if it has any,
// hold the survivor's.
export function slotFor(item) {
  const { slotsOf, slots } = bookData();
  return (slotsOf.get(item.templateId.toLowerCase()) ?? []).find((slotId) => {
    const personalities = slots[slotId].personalities ?? [];
    return !personalities.length || personalities.some((tag) => tag.toLowerCase() === String(item.attributes?.personality ?? "").toLowerCase());
  });
}

export function findPageItem(tracker, id) {
  const templateId = pageTemplateId(id).toLowerCase();
  return Object.entries(tracker.profile.items).find(([, item]) => item.templateId.toLowerCase() === templateId)?.[0];
}

// The slotted items of every book profile, by slot.
export function slottedItems(session) {
  const filled = new Map();
  for (const profileId of bookProfiles()) {
    for (const [itemId, item] of Object.entries(session.profile(profileId).profile.items)) {
      if (isPageItem(item)) continue;
      const slotId = slotFor(item);
      if (slotId && !filled.has(slotId)) filled.set(slotId, { itemId, item, profileId, slotId });
    }
  }
  return filled;
}

// 🟡 Core's rule (the states Epic's MCP wrote aren't seen): a section is Completed once every slot is filled and a page
// once every section is; Claimed (a page or section reward claimed) stays.
export function refreshPage(session, id, filled = slottedItems(session)) {
  const page = bookData().pages[id];
  const tracker = session.profile(page.profile);
  const itemId = findPageItem(tracker, id);
  if (!itemId) return;
  const { attributes } = tracker.profile.items[itemId];
  const before = Array.isArray(attributes.sectionStates) ? attributes.sectionStates : [];
  const stateOf = (sectionId) => before.find((entry) => String(entry.section).toLowerCase() === sectionId.toLowerCase())?.state ?? "Active";

  const sectionStates = page.sections.flatMap((sectionId) => {
    const state = stateOf(sectionId) === "Claimed" ? "Claimed"
      : (bookData().sections[sectionId]?.slots ?? []).every((slotId) => filled.has(slotId)) ? "Completed" : "Active";
    return state === "Active" ? [] : [{ section: sectionId, state }];
  });
  const complete = sectionStates.length === page.sections.length;
  const state = attributes.state === "Claimed" ? "Claimed" : complete ? "Completed" : "Active";

  if (JSON.stringify(sectionStates) !== JSON.stringify(before)) tracker.setItemAttribute(itemId, "sectionStates", sectionStates);
  if (state !== attributes.state) tracker.setItemAttribute(itemId, "state", state);
}

// A CollectionBookPage grant (homebaseonboarding's hidden rewards unlock every page): the page joins profile0's
// collection_book.pages and gets its page item in its book profile.
export function unlockPage(session, name) {
  const id = pageId(name);
  if (!id) return false;
  const account = session.profile("profile0");
  const book = account.profile.stats.attributes.collection_book ?? { pages: [], maxBookXpLevelAchieved: 0 };
  if (!book.pages.some((known) => known.toLowerCase() === id.toLowerCase())) account.setStat("collection_book", { ...book, pages: [...book.pages, id] });
  addPageItem(session, id);
  return true;
}

export function addPageItem(session, id) {
  const tracker = session.profile(bookData().pages[id].profile);
  if (findPageItem(tracker, id)) return;
  tracker.addItem(crypto.randomUUID(), { templateId: pageTemplateId(id), attributes: { sectionStates: [], state: "Active" }, quantity: 1 });
  refreshPage(session, id);
}

export const isUnlocked = (session, id) => Boolean(findPageItem(session.profile(bookData().pages[id].profile), id));

// The special pages nothing in the data grants (homebaseonboarding's hidden rewards unlock the standard pages only; no
// quest, card pack or book reward names a PageSpecial_* page) and no running event gives (events/fortnitemares.js,
// events/winter2017.js): Epic's servers gave them when their items arrived, and accounts kept them. Each is given to
// every book profile of a build whose data has the page (profiles/setup.js), when the book first loads there:
// - the first Storm Zone's (from 1.7.2's data, the first with a book): the Hydraulic weapons, ore and crystal
//   ("Storm Zone Items", CollectionCategoryTable HydraulicWeapons), and the Storm Zone heroes;
// - the Scavenger weapons, ore and crystal, and the Scavenger heroes ("Scavenger Items", from 1.7.2's data);
// - the Vindertech weapons, ranged and melee, ore and crystal ("Vindertech", StormZone2: from 1.9's data, which
//   already has their schematics, ahead of 1.9.1's Mutant Storms);
// - Spring It On!'s Lunar New Year: its Dragon weapons, ore and crystal, and its heroes (2.5's data: "Each Llama will
//   contain a Lunar New Years Hero, or a Dragon weapon");
// - Into the Storm's (3.5.1, CL-4000805): the Neon weapons, ranged and melee, ore and crystal, and the Cyberpunk heroes
//   ("Cyberpunk Heroes ... available in the new 'Into the Storm' event Llama", "Neon Weapon set added");
// - Blockbuster's (4.0, CL-4039451): the Military weapons, ore and crystal, and the Shadow Ops heroes ("Added the Military
//   weapons set, available via Blockbuster Llamas", "[New] 8 "Shadow Ops" Heroes").
export const specialPages = [
  "PageSpecial_Hydraulic", "PageSpecial_Hydraulic_Crystal", "PageSpecial_StormZone_Heroes",
  "PageSpecial_Scavenger", "PageSpecial_Scavenger_Crystal", "PageSpecial_Scavenger_Heroes",
  "PageSpecial_Weapons_Ranged_StormZone2", "PageSpecial_Weapons_Ranged_StormZone2_Crystal",
  "PageSpecial_Weapons_Melee_StormZone2", "PageSpecial_Weapons_Melee_StormZone2_Crystal",
  "PageSpecial_Weapons_ChineseNewYear2018", "PageSpecial_Weapons_Crystal_ChineseNewYear2018", "PageSpecial_ChineseNewYear2018_Heroes",
  "PageSpecial_StormZoneCyber_Ranged", "PageSpecial_StormZoneCyber_Ranged_Crystal", "PageSpecial_StormZoneCyber_Melee",
  "PageSpecial_StormZoneCyber_Melee_Crystal", "PageSpecial_StormZoneCyber_Heroes",
  "PageSpecial_Blockbuster2018_Ranged", "PageSpecial_Blockbuster2018_Ranged_Crystal", "PageSpecial_Blockbuster2018_Heroes"
];

// From 5.0 (CL-4214610) every special page of the build's data, as each set brings its own and 8.40 (CL-6005771) renames the earlier
// ones (Neon, Vindertech): Road Trip's heroes and Flintlock weapons (5.0), Survive the Holidays' (5.10), the Rat Rod (6.20),
// Medieval (7.10), Steampunk (8.20), Retro Sci-Fi (9.20), Boombox (10.20) and Black Metal (11.10) weapons, the heroes of each and
// so on, two of them misspelled in the data (PageSepcial_Weapons_FortNitemares, PageSpecila_RetroSciFi_Heroes). The SMGs' standard
// pages (10.10, CL-7955722) aren't among homebaseonboarding's either, nor Battle Breakers' heroes (11.20).
// Fortnitemares' and Luck of the Storm's come with their event before 11.20 (CL-10297577), which gives them all (events/mythicstormking.js).
const everySetBuild = 4214610;
const everySpecialPageBuild = 10297577;
const ungranted = /^page(special_|sepcial_|specila_|_ranged_smgs_weapons|promo_heroes_bbpromo$)/i;
const eventPage = /^pagespecial_(halloween2017_|springiton2018_people$)/i;
export function specialBookPages() {
  const build = Number(currentBuild());
  if (!(build >= everySetBuild)) return specialPages.map(pageId).filter(Boolean);
  return Object.keys(bookData().pages).filter((id) => ungranted.test(id) && (build >= everySpecialPageBuild || !eventPage.test(id)));
}
