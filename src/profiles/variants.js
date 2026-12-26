import crypto from "node:crypto";
import { currentBuild } from "../builds/context.js";
import { athenaCosmetics, athenaVariantTokens } from "../gamedata/athena.js";
import { log } from "../log.js";
import { pickedStyle } from "./pickedstyles.js";

// 4.0's (CL-4039451) cosmetic styles (Core-Backend: Season 4's progressive outfits): Carbide and Omega
// (CID_115_Athena_Commando_M_CarbideBlue, CID_116_..._CarbideBlack) have ItemVariants, a FortCosmeticCharacterPartVariant
// whose channel (Cosmetics.Variant.Channel.Progressive) has six options, Stage0 (bIsDefault, bStartUnlocked) to Stage5,
// and the Battle Pass's progressive challenges (Quest_BR_LevelUp_SeasonLevel_ProgressiveA/B_01 to _05: season level 10,
// 20, 30, 40 and 65) give a CosmeticVariantToken (VTID_002 to _011, FortVariantTokenType) for each stage: cosmetic_item,
// VariantChanelTag, VariantNameTag (tools/extractor: athena.json cosmetics[].variants, variantTokens).
//
// The athena profile keeps a cosmetic's styles as its item's variants attribute, [{channel, active, owned}], the
// FMcpVariantReader 4.0's UFortMcpProfileAthena reads (Channel, Active, Owned: FStrings, the tags' last part, the client
// putting "Cosmetics.Variant.Channel." and "Cosmetics.Variant.Property." back in front: both prefixes are in 4.0's exe).
// EquipBattleRoyaleCustomization takes the same struct as variantUpdates, the locker's style picker.
//
// From 6.00 (CL-4402180, Season 6) Battle Pass tiers give tokens too (Core-Backend #332): AthenaSeason6's
// BookXpSchedulePaid has VTID_033_PetCarrier_Dog_StyleB at tier 59, VTID_035_PetCarrier_Dragon_StyleB at 74,
// VTID_034_PetCarrier_Dog_StyleC at 90 and VTID_036_PetCarrier_Dragon_StyleC at 98 (Bonesy's and Scales' Material Mat1 and
// Mat2, "Unlock at Tier 59" in the locker; bCreateGiftbox false, the tier's GB_BattlePass lists them), given as a challenge's
// are (profiles/seasons.js). Calamity's and Dire's stages and colours are their progressive challenges' rewards
// (Quest_BR_S6_Gain_SeasonXP_ProgressiveA/B_*, Quest_BR_S6_Complete_WeeklyChallenges_ProgressiveA/B_*: profiles/athena.js).

// A cosmetic's styles as the profile names them, each channel at its default with every option the asset starts unlocked
// (bStartUnlocked; the default always is), as the locker's Edit Styles itself reads the asset. Any other is owned only once
// something gives it. Until 14.20 an option without a CosmeticVariantToken came with the cosmetic too (Core-Backend #259), but
// the data has none of those to give: Season 14's Thor BLUE, She-Hulk and Iron Man SUIT (bHideIfNotOwned) are worn through the
// built-in emote alone, whose ItemAccessToken is the Awakening Challenges' reward, and so are TNTina's cartoon stages and the
// slurp outfits' MONSTER. [] for a cosmetic without any.
export const defaultVariants = (templateId) => {
  const key = cosmeticKey(templateId);
  const bought = boughtStyles[String(key).toLowerCase()] ?? [];
  return (athenaCosmetics()[key]?.variants ?? []).map(({ channel, default: active, options = [], unlocked = [] }) => ({ channel, active,
    owned: [...new Set([active, ...unlocked, ...options.filter((option) => bought.includes(`${channel}.${option}`))])] }));
};

// The one locked style that is neither hidden nor earned: Waypoint's NO HAT AND MASK, an item shop outfit's. 7.40's (CL-5203069)
// data alone locks it, without a token; from 8.00 (CL-5625478) it starts unlocked.
const boughtStyles = { "athenacharacter:cid_290_athena_commando_f_bluebadass": ["Parts.Stage2"] };

// The keys of a build's record (athenaCosmetics, athenaVariantTokens) by lower case, made once for each: the full locker
// asks for thousands.
const recordKeys = new WeakMap();
function keyOf(record, id) {
  if (!recordKeys.has(record)) {
    const keys = new Map();
    for (const key of Object.keys(record)) if (!keys.has(key.toLowerCase())) keys.set(key.toLowerCase(), key);
    recordKeys.set(record, keys);
  }
  return recordKeys.get(record).get(String(id).toLowerCase());
}

const cosmeticKey = (templateId) => keyOf(athenaCosmetics(), templateId);
function findHeld(profile, templateId) {
  const wanted = String(templateId).toLowerCase();
  return Object.keys(profile.items).find((itemId) => profile.items[itemId].templateId.toLowerCase() === wanted);
}

// A style the way the data names it (Core-Backend #315): the soccer outfits' jersey colours are tags below the property
// prefix ("Color.Brazil" of Cosmetics.Variant.Property.Color.Brazil), which an earlier extraction cut to their last part
// ("Brazil"), so profiles may hold that; the client matches the whole name, so it is taken back to the data's.
const canonicalStyle = (channel, tag) => {
  if (typeof tag !== "string") return tag;
  const options = (athenaCosmetics()[channel.cosmetic]?.variants ?? []).find((entry) => entry.channel === channel.channel)?.options ?? [];
  return options.includes(tag) ? tag : options.find((option) => option.endsWith(`.${tag}`)) ?? tag;
};

// The item's variants with every channel the data names (a cosmetic granted before its build's data had styles has none).
function variantsOf(item) {
  const held = Array.isArray(item.attributes.variants) ? item.attributes.variants : [];
  const channels = defaultVariants(item.templateId);
  const cosmetic = cosmeticKey(item.templateId);
  const merged = channels.map((channel) => {
    const kept = held.find((entry) => entry?.channel === channel.channel);
    const named = (tag) => canonicalStyle({ cosmetic, channel: channel.channel }, tag);
    return kept ? { channel: channel.channel, active: typeof kept.active === "string" ? named(kept.active) : channel.active,
      owned: [...new Set([...channel.owned, ...(Array.isArray(kept.owned) ? kept.owned.map(named) : [])])] } : channel;
  });
  return [...merged, ...held.filter((entry) => !channels.some((channel) => channel.channel === entry?.channel))];
}

// A CosmeticVariantToken of the build's data by its template id (any case), or undefined.
const variantToken = (tokenId) => {
  const tokens = athenaVariantTokens() ?? {};
  return tokens[keyOf(tokens, tokenId)];
};

// The styles the admin panel's full locker gave that the player hasn't earned since (profile.coreGrantedStyles, Core's,
// never sent: token ids, lower case), for Remove granted to take back (Core-Backend #335), as coreGrantedCosmetics lists
// its cosmetics (profiles/athena.js).
const panelStyles = (profile) => profile.coreGrantedStyles ?? [];

// A CosmeticVariantToken reward: its style owned on its cosmetic's item. Returns whether the token is one the requesting
// build's data has. A token for a cosmetic the locker lacks is kept (profile.coreVariantTokens, Core's, never sent) and
// unlocks the style once the cosmetic comes (applyHeldVariantTokens). A style earned this way is the player's for good:
// no longer the panel's to take back, if the full locker gave it first.
export function grantVariantToken(session, tokenId) {
  const token = variantToken(tokenId);
  if (!token) return false;
  const { profile } = session.profile("athena");
  const id = String(tokenId).toLowerCase();
  if (panelStyles(profile).includes(id)) profile.coreGrantedStyles = panelStyles(profile).filter((held) => held !== id);
  holdVariantToken(session, tokenId);
  return ownVariantToken(session, tokenId, token);
}

// An earned token is also an athena item of its own (Core-Backend #516), as Epic's profiles held it: the client asks for
// the item, not the style. 12.21's (CL-12353830; 12.10's UI is the same) henchmen room state, 0xffff800962431120 (bound to
// the profile's update delegates), sets UAthenaSpatialHenchmenInspectionRoom's bHasAlterVariant and bHasEgoVariant from
// an item lookup by template (0xffff80095e73eb30) of the Final SHADOW and GHOST Missions' tokens (VTID_507 and _506); only
// with one held does it close the other mission and dress the room's Brutus in that style (0xffff8009623f5860), and
// Brutus's outfit is EVariantUnlockType::ExclusiveChoice. Held once, quantity 1; the admin panel's styles are no such item.
export const heldVariantTokenItem = (profile, tokenId) => findHeld(profile, `CosmeticVariantToken:${String(tokenId).split(":").pop()}`);

function holdVariantToken(session, tokenId) {
  const tracker = session.profile("athena");
  const templateId = `CosmeticVariantToken:${String(tokenId).split(":").pop().toLowerCase()}`;
  const held = heldVariantTokenItem(tracker.profile, templateId);
  if (held) return held;
  const itemId = crypto.randomUUID();
  tracker.addItem(itemId, { templateId, attributes: { item_seen: false }, quantity: 1 });
  return itemId;
}

// Of tokenIds, those of the build's data whose item athena lacks (held before #516 gave the item: their style alone).
export const unheldVariantTokens = (profile, tokenIds) => [...new Set(tokenIds.map((tokenId) => String(tokenId).toLowerCase()))]
  .filter((tokenId) => variantToken(tokenId) && !heldVariantTokenItem(profile, tokenId));

// Their items, for tokens earned before.
export function holdEarnedVariantTokens(session, tokenIds) {
  for (const tokenId of unheldVariantTokens(session.profile("athena").profile, tokenIds)) {
    holdVariantToken(session, tokenId);
    log("Battle Royale", `${session.accountId}: ${tokenId}, earned before, is held`);
  }
}

// The box an earned token's style is announced in, the lobby's "{LootItemName}" screen (Core-Backend #516): a token with
// bCreateGiftbox (athena.json variantTokens giftBox: Brutus's VTID_506 and _507) comes in GiftBox:GB_VariantTokenApplied
// (Items/GiftBoxes; RestrictToSubgame Athena, header ItemReceivedVariationReceived, bReuseExistingBoxIfPossible). 🟡 12.10
// (CL-11883027) is the earliest build checked to have the box (its paks, FModel); no data names it, so the service chose it.
const firstVariantTokenGiftBoxBuild = 11883027;
export const variantTokenGiftBox = "GiftBox:gb_varianttokenapplied";
export const announcesVariantToken = (tokenId) => Number(currentBuild()) >= firstVariantTokenGiftBoxBuild && variantToken(tokenId)?.giftBox === true;

function ownVariantToken(session, tokenId, token) {
  const tracker = session.profile("athena");
  const { profile } = tracker;
  const itemId = findHeld(profile, token.cosmetic);
  if (!itemId) {
    profile.coreVariantTokens = [...new Set([...(profile.coreVariantTokens ?? []), String(tokenId).toLowerCase()])];
    log("Battle Royale", `${session.accountId} got the style ${token.variant} of ${token.cosmetic}, which the locker lacks yet`);
    return true;
  }
  const variants = variantsOf(profile.items[itemId]);
  const channel = variants.find((entry) => entry.channel === token.channel);
  const updated = channel ? variants.map((entry) => (entry === channel ? { ...entry, owned: [...new Set([...entry.owned, token.variant])] } : entry))
    : [...variants, { channel: token.channel, active: token.variant, owned: [token.variant] }];
  if (JSON.stringify(updated) !== JSON.stringify(profile.items[itemId].attributes.variants)) {
    tracker.setItemAttribute(itemId, "variants", updated);
    log("Battle Royale", `${session.accountId} unlocked ${token.cosmetic}'s style ${token.variant}`);
  }
  return true;
}

// The tokens kept for a cosmetic now in the locker.
export function applyHeldVariantTokens(session) {
  const { profile } = session.profile("athena");
  const kept = profile.coreVariantTokens ?? [];
  if (!kept.length) return;
  const tokens = athenaVariantTokens();
  const ready = kept.filter((tokenId) => {
    const token = tokens[Object.keys(tokens).find((id) => id.toLowerCase() === tokenId)];
    return token && findHeld(profile, token.cosmetic);
  });
  if (!ready.length) return;
  profile.coreVariantTokens = kept.filter((tokenId) => !ready.includes(tokenId));
  for (const tokenId of ready) grantVariantToken(session, tokenId);
}

// Of tokenIds (CosmeticVariantToken template ids), those whose style the locker lacks: the build's data has the token, it
// isn't kept for a cosmetic still to come (profile.coreVariantTokens), and the cosmetic's item doesn't own the style.
// Lower-cased ids.
export function missingVariantTokens(profile, tokenIds) {
  const kept = new Set(profile.coreVariantTokens ?? []);
  return [...new Set(tokenIds.map((tokenId) => String(tokenId).toLowerCase()))].filter((tokenId) => {
    const token = variantToken(tokenId);
    if (!token || kept.has(tokenId)) return false;
    const itemId = findHeld(profile, token.cosmetic);
    return !itemId || !variantsOf(profile.items[itemId]).some((entry) => entry.channel === token.channel && entry.owned.includes(token.variant));
  });
}

// Styles the season's rewards gave that the locker lacks (Core-Backend #332): until then a tier's CosmeticVariantToken
// (6.00's Bonesy and Scales styles) went nowhere, so tiers reached before then come with their styles now.
export function grantMissingVariantTokens(session, tokenIds) {
  for (const tokenId of missingVariantTokens(session.profile("athena").profile, tokenIds)) {
    log("Battle Royale", `${session.accountId}: ${tokenId}, a season reward already reached, gives its style`);
    grantVariantToken(session, tokenId);
  }
}

// A style token taken back (the admin panel's Battle Pass reset, battlepass/reset.js): no longer kept for a cosmetic to
// come, and its style no longer owned on the cosmetic's item, unless the cosmetic owns that style from the start; an item
// showing it goes back to the channel's default. Returns whether anything changed.
export function takeBackVariantToken(session, tokenId) {
  const token = variantToken(tokenId);
  if (!token) return false;
  const tracker = session.profile("athena");
  const { profile } = tracker;
  const id = String(tokenId).toLowerCase();
  const kept = profile.coreVariantTokens ?? [];
  const wasKept = kept.includes(id);
  if (wasKept) profile.coreVariantTokens = kept.filter((held) => held !== id);
  const tokenItem = heldVariantTokenItem(profile, tokenId);
  if (tokenItem) tracker.removeItem(tokenItem);
  const took = wasKept || Boolean(tokenItem);
  const itemId = findHeld(profile, token.cosmetic);
  const start = itemId && defaultVariants(profile.items[itemId].templateId).find((entry) => entry.channel === token.channel);
  if (!itemId || start?.owned.includes(token.variant)) return took;
  const variants = variantsOf(profile.items[itemId]);
  const owning = variants.find((entry) => entry.channel === token.channel && entry.owned.includes(token.variant));
  if (!owning) return took;
  const updated = variants.map((entry) => {
    if (entry !== owning) return entry;
    const owned = entry.owned.filter((tag) => tag !== token.variant);
    return { ...entry, active: entry.active === token.variant ? start?.active ?? owned[0] : entry.active, owned };
  }).filter((entry) => entry.owned.length);
  if (updated.length) tracker.setItemAttribute(itemId, "variants", updated);
  else tracker.removeItemAttribute(itemId, "variants");
  log("Battle Royale", `${session.accountId} no longer owns ${token.cosmetic}'s style ${token.variant}`);
  return true;
}

// Whether the locker owns a token's style ({cosmetic, channel, variant}) as its item holds it, whichever build's data
// names the token. itemId: the cosmetic's item, null for none, when the caller has looked it up (items.js heldTemplates).
export function ownsTokenStyle(profile, token, itemId = findHeld(profile, token.cosmetic)) {
  const held = itemId && Array.isArray(profile.items[itemId].attributes?.variants) ? profile.items[itemId].attributes.variants : [];
  return held.some((entry) => entry?.channel === token.channel && Array.isArray(entry.owned) && entry.owned.includes(token.variant));
}

// The admin panel's full locker (Core-Backend #335, profiles/athena.js grantLockerStyles): a style of the requesting
// build's data (its token) owned on a cosmetic the locker holds and that lacks it, noted as the panel's
// (coreGrantedStyles). Returns whether it was given.
export function grantPanelVariantToken(session, tokenId) {
  const token = variantToken(tokenId);
  const { profile } = session.profile("athena");
  if (!token || !findHeld(profile, token.cosmetic)) return false;
  // One the player won before the cosmetic came is theirs, not the panel's.
  applyHeldVariantTokens(session);
  const id = String(tokenId).toLowerCase();
  if (!missingVariantTokens(profile, [id]).length) return false;
  ownVariantToken(session, tokenId, token);
  profile.coreGrantedStyles = [...new Set([...panelStyles(profile), id])];
  return true;
}

// A RichColor channel's style (12.00 to 12.30, Maya's FortCosmeticRichColorVariant, CID_695: Cosmetics.Variant.Channel.RichColor,
// its one option Cosmetics.Variant.Property.RichColor, bStartUnlocked false, no token). The profile names it "RichColor.<hex>",
// the colour after the dot: 12.30's (CL-12624643) athena item reader, 0xFFFF80092027A3E0, takes an active or owned entry
// starting "RichColor." apart at the dot into the Property.RichColor tag and the FMcpVariantChannelInfo's CustomData (the
// hex), and UFortCosmeticRichColorVariant::GetJsonWriterData (vtable slot 76, 0xFFFF800920BDC180) and the locker's
// variantUpdates writer (0xFFFF8009231429F0, called by UAthenaItemSelectorScreenBase::SaveAndExit's save 0xFFFF800922FFA360)
// write "RichColor.%s" back, the locker's with owned []. 12.21 (CL-12353830) has the same "RichColor." and "RichColor.%s"
// strings. The hex is kept as the build's client sends it: 8 digits (an FColor) up to 12.21, 32 (FLinearColor's raw bits,
// "%08X%08X%08X%08X") on 12.30.
// 13.00 (CL-13649278) to 13.40 have six such channels on the Build-A-Brella (Umbrella_BuildABrella: RichColor the trail,
// RichColor2 to RichColor6 the canopy, shaft, topper, handle and second canopy colour; rewardgraphs.js), each owned through a
// token (VTID_640 to 645) whose style is the bare "RichColor". 13.40's item reader is 0x22C7680, its locker writer 0x54D77D0.
const richColorChannels = /^RichColor\d*$/;
export const isRichColorChannel = (channel) => typeof channel === "string" && richColorChannels.test(channel);
const richColorStyle = /^RichColor\.(?:[0-9A-Fa-f]{8}|[0-9A-Fa-f]{32})$/;
export const isRichColorStyle = (style) => typeof style === "string" && richColorStyle.test(style);

// A RichColor channel's entry with the picked colour. A token's "RichColor" stays owned: it is what unlocked the channel
// (ownsTokenStyle, takeBackVariantToken). 🟡 Without one (Maya) owned holds the picked colour only: no client data says what
// Epic's owned list held for a free colour; the reader takes either "RichColor" or "RichColor.<hex>" as Property.RichColor.
const withRichColor = (channel, owned, style) => {
  const kept = owned.filter((held) => !isRichColorStyle(held));
  return { channel, active: style, owned: kept.length ? kept : [style] };
};

// The item's RichColor channel set to style ("RichColor.<hex>"): the colour the player picked on Maya's or the
// Build-A-Brella's screen (profiles/rewardgraphs.js).
export function setRichColor(session, itemId, channel, style) {
  const tracker = session.profile("athena");
  const item = tracker.profile.items[itemId];
  if (!item || !isRichColorChannel(channel) || !isRichColorStyle(style)) return;
  const variants = variantsOf(item);
  const picked = withRichColor(channel, variants.find((entry) => entry.channel === channel)?.owned ?? [], style);
  const updated = variants.some((entry) => entry.channel === channel)
    ? variants.map((entry) => (entry.channel === channel ? picked : entry)) : [...variants, picked];
  if (JSON.stringify(updated) !== JSON.stringify(item.attributes.variants)) tracker.setItemAttribute(itemId, "variants", updated);
}

// EquipBattleRoyaleCustomization's variantUpdates on the slotted item: each channel's active style, when the item owns it.
// A RichColor channel the item has takes any colour and nothing else, as the locker sends the one it read back with owned []
// (see isRichColorChannel): "RichColor." for a channel without a colour yet. A channel whose style is a value the player sets
// (profiles/pickedstyles.js: the Boundless heroes' colours and sticker, a jersey number) is the item's from the first pick.
export function applyVariantUpdates(session, itemId, updates) {
  if (!itemId || !Array.isArray(updates) || !updates.length) return;
  const tracker = session.profile("athena");
  const item = tracker.profile.items[itemId];
  if (!item) return;
  const cosmetic = athenaCosmetics()[cosmeticKey(item.templateId)];
  const picked = new Map();
  for (const update of updates) {
    const entry = pickedStyle(item.templateId, cosmetic, update ?? {});
    if (entry) picked.set(entry.channel, entry);
  }
  const variants = variantsOf(item);
  for (const entry of picked.values()) if (!variants.some((held) => held.channel === entry.channel)) variants.push(entry);
  if (!variants.length) return;
  const updated = variants.map((entry) => {
    if (picked.has(entry.channel)) return picked.get(entry.channel);
    const update = updates.find((candidate) => candidate?.channel === entry.channel);
    if (update && isRichColorChannel(entry.channel)) {
      return isRichColorStyle(update.active) ? withRichColor(entry.channel, entry.owned, update.active) : entry;
    }
    return update && typeof update.active === "string" && entry.owned.includes(update.active) ? { ...entry, active: update.active } : entry;
  });
  if (JSON.stringify(updated) !== JSON.stringify(item.attributes.variants)) tracker.setItemAttribute(itemId, "variants", updated);
}

// Owned cosmetics whose item lacks styles it owns from the start (Core-Backend #259): a cosmetic granted before its build's
// data had styles (4.0's game data came with 6ec4ace), or by a build without them (the full locker gives every build's
// cosmetics, with the giving build's styles), has no variants, or a channel or option missing, and the locker's Edit
// Styles shows them locked. Item ids; [] on a build whose data has no styles.
export function itemsMissingVariants(profile) {
  if (!Object.values(athenaCosmetics()).some((cosmetic) => cosmetic.variants?.length)) return [];
  return Object.keys(profile.items).filter((itemId) => {
    const item = profile.items[itemId];
    const channels = defaultVariants(item.templateId);
    if (!channels.length) return false;
    const held = Array.isArray(item.attributes?.variants) ? item.attributes.variants : [];
    return channels.some((channel) => {
      const kept = held.find((entry) => entry?.channel === channel.channel);
      return !kept || typeof kept.active !== "string" || !Array.isArray(kept.owned) || channel.owned.some((option) => !kept.owned.includes(option))
        || [kept.active, ...kept.owned].some((tag) => canonicalStyle({ cosmetic: cosmeticKey(item.templateId), channel: channel.channel }, tag) !== tag);
    });
  });
}

// Those items' styles filled in, keeping the active style and what challenges unlocked.
export function grantDefaultVariants(session) {
  const tracker = session.profile("athena");
  for (const itemId of itemsMissingVariants(tracker.profile)) {
    tracker.setItemAttribute(itemId, "variants", variantsOf(tracker.profile.items[itemId]));
    log("Battle Royale", `${session.accountId}: ${tracker.profile.items[itemId].templateId} gets the styles it owns`);
  }
}

// Styles taken off the items that own them (profiles/athena.js settleFreeStyles): styles is a Map of a cosmetic's lower-cased id
// to its "channel.option" names. An item showing one goes back to its channel's default.
export function takeStyles(session, styles) {
  const tracker = session.profile("athena");
  for (const [itemId, item] of Object.entries(tracker.profile.items)) {
    const taken = styles.get(item.templateId.toLowerCase());
    const held = item.attributes?.variants;
    if (!taken || !Array.isArray(held)) continue;
    const defaults = defaultVariants(item.templateId);
    const kept = held.map((entry) => {
      const goes = (option) => taken.has(`${entry?.channel}.${option}`);
      if (!Array.isArray(entry?.owned) || !(goes(entry.active) || entry.owned.some(goes))) return entry;
      const owned = entry.owned.filter((option) => !goes(option));
      const start = defaults.find((channel) => channel.channel === entry.channel)?.active ?? owned[0];
      return { ...entry, active: goes(entry.active) ? start : entry.active, owned };
    }).filter((entry) => !Array.isArray(entry?.owned) || entry.owned.length);
    if (JSON.stringify(kept) === JSON.stringify(held)) continue;
    tracker.setItemAttribute(itemId, "variants", kept);
    log("Battle Royale", `${session.accountId}: ${item.templateId} keeps only the styles that can be unlocked`);
  }
}

// Styles an admin adds by hand (Core-Backend #305): channels and the options owned in them, as the profile names them
// (the tags' last part: "Material" and "Mat2", "Progressive" and "Stage3"). A full tag (Cosmetics.Variant.Channel.Material,
// Cosmetics.Variant.Property.Mat2) is cut to its last part, as the client puts the prefixes back in front.
// A tag below the property prefix keeps its dots (Cosmetics.Variant.Property.Color.Brazil is Color.Brazil, the soccer
// outfits' jersey colours, Core-Backend #315); a tag typed without it is taken as it is.
export const styleTag = (value) => {
  const text = String(value ?? "").trim();
  const prefix = /^Cosmetics\.Variant\.(?:Property|Channel)\./i.exec(text);
  const tag = prefix ? text.slice(prefix[0].length) : text;
  return /^[A-Za-z0-9_-]{1,64}(\.[A-Za-z0-9_-]{1,64}){0,3}$/.test(tag) ? tag : null;
};

export const maxStyleChannels = 16;
export const maxStyleOptions = 64;

// The held item of a template id (any case; the id without its type, CID_115_..., names the cosmetic too), or undefined.
export const heldItemId = (profile, templateId) => findHeld(profile, templateId) ?? (String(templateId).includes(":") ? undefined
  : Object.keys(profile.items).find((itemId) => profile.items[itemId].templateId.toLowerCase().endsWith(`:${String(templateId).toLowerCase()}`)));

// The template ids (lower case) of the cosmetics the build's data gives styles, for the admin panel's Styles button.
export const styledCosmeticIds = () => new Set(Object.entries(athenaCosmetics()).filter(([, cosmetic]) => cosmetic.variants?.length).map(([id]) => id.toLowerCase()));

// The channels the build's data names for a cosmetic, [{channel, default, options}]; [] when it names none.
export const dataStyleChannels = (templateId) => (athenaCosmetics()[cosmeticKey(templateId)]?.variants ?? [])
  .map(({ channel, default: active, options = [] }) => ({ channel, default: active, options: [...options] }));

// styles [{channel, tags, active}] on an owned item. Adding owns each tag in its channel (a channel the item lacks is
// added, its active style the one asked for or its first tag); remove takes the tags out (a channel left with none goes),
// except the styles the cosmetic owns from the start (defaultVariants), which would come back at the next login. The
// active style moves to an owned one when its own goes. The styles of earnedTokens (the season's rewards reached,
// profiles/seasons.js givenVariantTokens) stay too, as they would also come back. Returns {changed, kept: ["channel.tag"]}.
export function editItemStyles(session, itemId, styles, { remove = false, earnedTokens = [] } = {}) {
  const tracker = session.profile("athena");
  const item = tracker.profile.items[itemId];
  let variants = variantsOf(item).map((entry) => ({ ...entry, owned: [...entry.owned] }));
  const earned = earnedTokens.map(variantToken).filter((token) => token && String(token.cosmetic).toLowerCase() === item.templateId.toLowerCase());
  const kept = [];
  for (const { channel, tags, active } of styles) {
    const entry = variants.find((candidate) => candidate.channel.toLowerCase() === channel.toLowerCase());
    if (remove) {
      if (!entry) continue;
      const fixed = new Set([...(defaultVariants(item.templateId).find((candidate) => candidate.channel === entry.channel)?.owned ?? []),
        ...earned.filter((token) => token.channel === entry.channel).map((token) => token.variant)]);
      for (const tag of tags) {
        const owned = entry.owned.find((option) => option.toLowerCase() === tag.toLowerCase());
        if (!owned) continue;
        if (fixed.has(owned)) kept.push(`${entry.channel}.${owned}`);
        else entry.owned = entry.owned.filter((option) => option !== owned);
      }
      if (!entry.owned.includes(entry.active)) entry.active = entry.owned[0];
      continue;
    }
    // A tag of another case than one held or the data's is that one.
    const data = dataStyleChannels(item.templateId).find((candidate) => candidate.channel.toLowerCase() === channel.toLowerCase());
    const known = [...(entry?.owned ?? []), ...(data?.options ?? [])];
    const named = (tag) => known.find((option) => option.toLowerCase() === tag.toLowerCase())
      ?? known.find((option) => option.toLowerCase().endsWith(`.${tag.toLowerCase()}`)) ?? tag;
    const added = [...new Set(tags.map(named))];
    if (!entry) {
      variants.push({ channel: data?.channel ?? channel, active: active && added.includes(named(active)) ? named(active) : added[0], owned: added });
      continue;
    }
    entry.owned = [...new Set([...entry.owned, ...added])];
    if (active && entry.owned.includes(named(active))) entry.active = named(active);
  }
  variants = variants.filter((entry) => entry.owned.length);
  const changed = JSON.stringify(variants) !== JSON.stringify(item.attributes.variants ?? []);
  if (changed) {
    if (variants.length) tracker.setItemAttribute(itemId, "variants", variants);
    else tracker.removeItemAttribute(itemId, "variants");
    log("Battle Royale", `${session.accountId}: ${remove ? "took styles off" : "gave styles to"} ${item.templateId} (admin panel)`);
  }
  return { changed, kept };
}
