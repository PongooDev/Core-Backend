import { athenaCosmetics } from "../gamedata/athena.js";

// Styles that are no option of a list but a value the player sets (Core-Backend #601): a free colour, a sticker, a jersey
// number, a slider. Their variants hold one definition (InlineVariant, ItemTextureVar) or none in place of the options
// array, so the data's variants (tools/extractor) don't list their channels, and a pick on one was dropped.
//
// 14.60 (CL-14786821, image offsets) writes and reads them as text after the kind:
// - the locker's variantUpdates (0x57A7040): active "RichColor.%s", "ItemTexture.%s", "FloatSlider.%s", owned [];
// - the item's variants (0x24BA220): active "<kind>.<value>", owned the bare kind for a colour or a sticker and
//   "Numeric.<min>.<max>" for a number, which is clamped to it;
// - what the client's own export gives as owned (UFortCosmeticVariant vfunc 77): the tag Property.RichColor (0x2F08EA0) or
//   ItemTexture (0x24A7D60), "Numeric.0.99" (0x27E4C90, the constructor's range) and "FloatSlider.0.0000-100.0000" (0x24A7BA0).
//   The reader makes no tag of that last one, so Core gives the bare "FloatSlider", which it does read.
// The reader starts from the asset's own defaults, so a channel never picked needs no entry.
// 5.41, 6.00, 10.40 and 12.21 have the same Numeric strings, 14.10 to 14.60 all four kinds.
const within = (pattern, most) => (style) => pattern.test(style) && Number(style.slice(style.indexOf(".") + 1)) <= most;
const kinds = {
  RichColor: { owned: "RichColor", takes: (style) => /^RichColor\.[0-9A-Fa-f]{32}$/.test(style) },
  // An emoticon or a spray by its template id, or none.
  ItemTexture: { owned: "ItemTexture", takes: (style) => {
    const [, item] = /^ItemTexture\.(None|AthenaDance:[A-Za-z0-9_-]{1,96})$/i.exec(style) ?? [];
    if (!item || item.toLowerCase() === "none") return Boolean(item);
    const wanted = item.toLowerCase();
    return Object.entries(athenaCosmetics()).some(([id, cosmetic]) => id.toLowerCase() === wanted
      && ["AthenaEmojiItemDefinition", "AthenaSprayItemDefinition"].includes(cosmetic?.class));
  } },
  Numeric: { owned: "Numeric.0.99", takes: within(/^Numeric\.\d{1,2}$/, 99) },
  FloatSlider: { owned: "FloatSlider", takes: within(/^FloatSlider\.\d{1,3}(?:\.\d{1,6})?$/, 100) }
};

// The cosmetics with such channels up to 14.60, channel -> kind, read in 14.60's files (14.50's are the same but for the
// Football20 outfits, which come with 14.60). One list for every build: a build's client sends only the channels its own
// asset has. Those that start locked are left out: Maya's and the Build-A-Brella's colours (bStartUnlocked false) come
// through their reward graphs (profiles/rewardgraphs.js). A later build's data names its own (pickedVariants, tools/extractor).
const boundless = { RichColor: "RichColor", RichColor2: "RichColor", RichColor3: "RichColor", RichColor4: "RichColor", RichColor5: "RichColor",
  RichColor6: "RichColor", Numeric: "ItemTexture" };
const jerseyNumber = { Numeric: "Numeric" };
const corruption = { Corruption: "FloatSlider" };
const outfits = [
  [/^cid_(?:85[5-9]|86[0-4])_athena_commando_[mf]_elastic(?:_[b-e])?$/, boundless],
  [/^cid_(?:14[4-9]|15[01])_athena_commando_[mf]_soccer(?:dude|girl)[a-d]$/, jerseyNumber],
  [/^cid_(?:20[7-9]|21[0-2]|23[89])_athena_commando_[mf]_football(?:dude|girl)[a-d]$/, jerseyNumber],
  [/^cid_(?:589|59[0-6])_athena_commando_[mf]_soccerzombie[a-d]$/, jerseyNumber],
  [/^cid_(?:93[7-9]|94[0-6])_athena_commando_[mf]_football20_/, jerseyNumber],
  [/^cid_85[2-4]_athena_commando_[mf]_(?:blackwidow|sniperhood|samuraiultraarmor)corrupt$/, corruption]
];
const others = {
  "athenabackpack:bid_606_blackwidowfemale_corrupt": corruption,
  "athenabackpack:bid_607_sniperhoodfemale_corrupt": corruption,
  "athenabackpack:bid_608_samuraiarmorultra_corrupt": corruption,
  "athenabackpack:bid_609_elasticcape": { RichColor3: "RichColor", RichColor4: "RichColor", Numeric: "ItemTexture" },
  "athenabackpack:bid_610_elastichologram": { Numeric: "ItemTexture" },
  "athenapickaxe:pickaxe_id_463_elastic1h": { RichColor3: "RichColor", RichColor4: "RichColor" }
};

function channelsOf(templateId, cosmetic) {
  if (cosmetic?.pickedVariants) return cosmetic.pickedVariants;
  const [type, name] = String(templateId).toLowerCase().split(":");
  return (type === "athenacharacter" ? outfits.find(([pattern]) => pattern.test(name))?.[1] : others[`${type}:${name}`]) ?? {};
}

// The item's variants entry for an update of one of its picked channels, or undefined when it has no such channel or the
// value isn't one of its kind (the locker sends "RichColor." for a channel never touched).
export function pickedStyle(templateId, cosmetic, { channel, active } = {}) {
  const channels = channelsOf(templateId, cosmetic);
  const kind = typeof channel === "string" && Object.hasOwn(channels, channel) ? kinds[channels[channel]] : undefined;
  return kind && typeof active === "string" && kind.takes(active) ? { channel, active, owned: [kind.owned] } : undefined;
}
