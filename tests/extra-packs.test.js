import { test } from "node:test";
import assert from "node:assert/strict";
import { post, send, startBackend, userLogin } from "./helpers.js";
import { inBuild } from "../src/builds/context.js";
import { buildVersions } from "../src/builds/detect.js";
import { configureExtraPacks, extraPackBuilds, extraPacks, findRealMoneyOffer, isOffered } from "../src/store/currency.js";
import { storefronts } from "../src/store/catalog.js";

// Extra packs (Core-Backend #563, store/currency.js): a season's packs offered on later builds while the admin panel has them on.
const v800 = "5203069";
const v820 = "5625478";
const v720 = "4727874";
const v930 = "7095426";
const v940 = "7315705";
const v1040 = "9380822";
const v1110 = "9901083";
const v1221 = "12353830";
const agent1221 = "Fortnite/++Fortnite+Release-12.21-CL-12353830 Windows/10.0.19045.1.256.64bit";
const laguna = findRealMoneyOffer("core_starter_br_s8");
const lagunaCosmetics = laguna.cosmetics;
const noProfile = { stats: { attributes: {} }, items: {} };
const changelists = Object.keys(buildVersions);

const offeredIds = (build, name) => inBuild(build, () => storefronts(noProfile, new Date(), { athena: noProfile, accountId: "acc", vbuckPacks: true }))
  .find((storefront) => storefront.name === name)?.catalogEntries.map((entry) => entry.offerId) ?? [];
const withPacks = (on, fn) => {
  configureExtraPacks(() => on);
  try {
    return fn();
  } finally {
    configureExtraPacks(() => ({}));
  }
};

test("#563: an extra pack is offered on later builds only while switched on, in the storefront that build sells packs in", () => {
  // Off (the default): the Laguna Pack is Season 8's only.
  assert.ok(!offeredIds(v1221, "BRStarterKits").includes(laguna.offerId));
  assert.ok(!offeredIds(v1040, "CurrencyStorefront").includes(laguna.offerId));
  withPacks({ [laguna.offerId]: true }, () => {
    // 12.21's Limited Time Offers section (BRStarterKits), with its own Season 8 art, which 12.21's data has.
    assert.ok(offeredIds(v1221, "BRStarterKits").includes(laguna.offerId));
    const entry = inBuild(v1221, () => storefronts(noProfile, new Date(), { athena: noProfile, accountId: "acc", vbuckPacks: true }))
      .find(({ name }) => name === "BRStarterKits").catalogEntries.find(({ offerId }) => offerId === laguna.offerId);
    assert.equal(entry.displayAssetPath, laguna.displayAssetPath);
    assert.equal(entry.prices[0].currencyType, "RealMoney");
    // Before 11.20 the Store tab's CurrencyStorefront, as in its own season.
    assert.ok(offeredIds(v1040, "CurrencyStorefront").includes(laguna.offerId));
    // The V-Bucks packs switch still governs real-money packs.
    assert.ok(!inBuild(v1221, () => storefronts(noProfile, new Date(), { athena: noProfile, accountId: "acc", vbuckPacks: false }))
      .find(({ name }) => name === "BRStarterKits")?.catalogEntries.some(({ offerId }) => offerId === laguna.offerId));
    // Another pack stays off.
    assert.ok(!offeredIds(v1221, "BRStarterKits").includes("core_starter_br_s7"));
  });
});

test("#563: an extra pack is never offered on a build older than its season, nor where the build's data lacks one of its items", () => {
  withPacks(Object.fromEntries(extraPacks().map(({ offerId }) => [offerId, true])), () => {
    // Season 7's 7.20 never gets Season 8's pack; Season 11's packs never reach 10.40.
    assert.ok(!offeredIds(v720, "CurrencyStorefront").includes(laguna.offerId));
    assert.ok(!offeredIds(v1040, "CurrencyStorefront").some((id) => ["core_starter_br_s11", "core_bundle_br_darkfire", "core_starter_br_s12"].includes(id)));
    // 8.00 is Season 8's but its data has none of Laguna's cosmetics.
    assert.ok(!offeredIds(v800, "CurrencyStorefront").includes(laguna.offerId));
    assert.equal(inBuild(v800, () => isOffered(laguna, noProfile)), false);
    assert.equal(inBuild(v820, () => isOffered(laguna, noProfile)), true);
  });
  for (const offer of extraPacks()) {
    const builds = extraPackBuilds(offer, changelists);
    for (const changelist of builds) {
      assert.ok(inBuild(changelist, () => Number(changelist) >= (offer.firstBuild ?? 0)), `${offer.offerId} on ${changelist}`);
    }
  }
  const lagunaBuilds = extraPackBuilds(laguna, changelists);
  assert.equal(lagunaBuilds[0], v820);
  assert.ok(lagunaBuilds.includes(v1221) && lagunaBuilds.includes(v1110));
  assert.ok(lagunaBuilds.every((changelist) => Number(changelist) >= Number(v820)));
  // A pack with an item no build has is offered nowhere.
  assert.deepEqual(extraPackBuilds({ ...laguna, cosmetics: [...lagunaCosmetics, "AthenaCharacter:CID_999_Athena_Commando_F_NotAnItem"] }, changelists), []);
  // Season 12's packs only on Season 12's builds; the Bassassin pack from its own first build.
  const bassassinBuilds = extraPackBuilds(findRealMoneyOffer("core_bundle_br_bassassin"), changelists);
  assert.equal(bassassinBuilds[0], v1221);
  assert.ok(bassassinBuilds.every((changelist) => Number(changelist) >= Number(v1221)));
});

test("#563/#564: a bundle shows its own display asset from the first build whose paks have it, else its grants from 11.20", () => {
  withPacks({ core_bundle_br_deepfreeze: true }, () => {
    const deepFreeze = findRealMoneyOffer("core_bundle_br_deepfreeze");
    const ownArt = "/Game/Catalog/DisplayAssets/DA_Featured_CID_TBD_Athena_Commando_M_RaptorArcticCamo_Bundle.DA_Featured_CID_TBD_Athena_Commando_M_RaptorArcticCamo_Bundle";
    // 6.30, its own season: as in its windows, with its own display asset.
    assert.ok(extraPackBuilds(deepFreeze, ["4573096"]).length === 1);
    // 8.20: the bundle's asset is in every later build's paks (7.10's, 9.00's, 9.30's, 12.21's, 12.30's), so the Store tab has it.
    assert.ok(offeredIds(v820, "CurrencyStorefront").includes("core_bundle_br_deepfreeze"));
    // 12.21's Limited Time Offers tile and details screen draw it (StoreMain_RMT_OfferDetails reads only the display asset).
    const entry = inBuild(v1221, () => storefronts(noProfile, new Date(), { athena: noProfile, accountId: "acc", vbuckPacks: true }))
      .find(({ name }) => name === "BRStarterKits").catalogEntries.find(({ offerId }) => offerId === "core_bundle_br_deepfreeze");
    assert.equal(entry.displayAssetPath, ownArt);
    assert.deepEqual(entry.itemGrants, []);
    // A bundle whose own asset no build is known to have: left out of the Store tab before 11.20, its grants listed from 11.20.
    const artless = { ...deepFreeze, displayAssetFrom: undefined };
    assert.deepEqual(extraPackBuilds(artless, [v820]), []);
    assert.deepEqual(extraPackBuilds(artless, [v1221]), [v1221]);
  });
  // Every pack with its own bundle asset shows it on 12.21, with no grants (the Wavebreaker, Final Reckoning and Darkfire packs too).
  withPacks(Object.fromEntries(extraPacks().map(({ offerId }) => [offerId, true])), () => {
    const kits = inBuild(v1221, () => storefronts(noProfile, new Date(), { athena: noProfile, accountId: "acc", vbuckPacks: true }))
      .find(({ name }) => name === "BRStarterKits").catalogEntries;
    for (const offerId of ["core_starter_br_s11", "core_bundle_br_finalreckoning", "core_bundle_br_darkfire", "core_bundle_br_bassassin"]) {
      const offered = kits.find((offer) => offer.offerId === offerId);
      assert.equal(offered.displayAssetPath, findRealMoneyOffer(offerId).displayAssetPath, offerId);
      assert.deepEqual(offered.itemGrants, [], offerId);
    }
  });
});

test("#563: the Breakpoint Challenge Pack is Season 9's, from 9.40, with Breakpoint's featured display asset", () => {
  const breakpoint = findRealMoneyOffer("core_bundle_br_breakpoint");
  assert.deepEqual([breakpoint.title, breakpoint.price, breakpoint.currencyCode, breakpoint.oncePerAccount, breakpoint.season, breakpoint.grants],
    ["Breakpoint Challenge Pack", 999, "USD", true, 9, []]);
  assert.equal(inBuild(v940, () => isOffered(breakpoint, noProfile, new Date(Date.UTC(2019, 6, 20)))), true);
  // 9.30's data has the cosmetics, but Epic sold the pack from 18 July, after 9.40's release.
  assert.equal(inBuild(v930, () => isOffered(breakpoint, noProfile)), false);
  assert.equal(inBuild(v820, () => isOffered(breakpoint, noProfile)), false);
  // As an extra pack: 9.40 on.
  const builds = extraPackBuilds(breakpoint, changelists);
  assert.equal(builds[0], v940);
  assert.ok(builds.includes(v1221));
});

const as = (port, path, token, userAgent = agent1221) =>
  send({ host: "127.0.0.1", port, path, headers: { "User-Agent": userAgent, ...(token ? { Authorization: `bearer ${token}` } : {}) } });
const open = (port, id) => as(port, `/purchase?showNavigation=true&namespace=fn&offers=${id}&analyticsSessionId=x`);
function complete(port, purchaseId) {
  const body = `purchaseId=${encodeURIComponent(purchaseId)}`;
  return send({ host: "127.0.0.1", port, method: "POST", path: "/purchase/complete",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "Content-Length": Buffer.byteLength(body), Origin: `http://127.0.0.1:${port}` } }, body);
}
const purchaseIdOf = (html) => /name="purchaseId" value="([^"]+)"/.exec(html)?.[1];
const query = (port, accountId, token, profileId) => send({ host: "127.0.0.1", port, method: "POST",
  path: `/fortnite/api/game/v2/profile/${accountId}/client/QueryProfile?profileId=${profileId}&rvn=-1`,
  headers: { "User-Agent": agent1221, Authorization: `bearer ${token}`, "Content-Type": "application/json", "Content-Length": 2 } }, "{}")
  .then((res) => res.body.profileChanges[0].profile);
const owns = (profile, templateId) => Object.values(profile.items).some((item) => item.templateId.toLowerCase() === templateId.toLowerCase());

test("#563: the admin panel lists every pack, switches one on, and 12.21 sells and gives Season 8's Laguna Pack once", async () => {
  const backend = await startBackend();
  try {
    const shop = (await as(backend.port, "/admin/api/shop")).body;
    const listed = shop.extraPacks.find(({ offerId }) => offerId === laguna.offerId);
    assert.deepEqual([listed.title, listed.season, listed.realMoney, listed.enabled], ["The Laguna Pack", 8, true, false]);
    assert.equal(listed.builds[0].changelist, v820);
    assert.ok(listed.builds.some(({ changelist, version }) => changelist === v1221 && version));
    assert.ok(shop.extraPacks.some(({ offerId, realMoney }) => offerId === "core_bundle_br_slurplegends" && !realMoney));

    const player = await userLogin(backend.port, "ExtraPackBuyer");
    const lagunaOf = async () => (await as(backend.port, "/fortnite/api/storefront/v2/catalog", player.token)).body.storefronts
      .find(({ name }) => name === "BRStarterKits")?.catalogEntries.find(({ offerId }) => offerId === laguna.offerId);
    assert.equal(await lagunaOf(), undefined);

    // Unknown packs are refused; a known one switches on.
    assert.equal((await post(backend.port, "/admin/api/settings", undefined, { extraPacks: { core_not_a_pack: true } })).status, 400);
    assert.equal((await post(backend.port, "/admin/api/settings", undefined, { extraPacks: { [laguna.offerId]: "yes" } })).status, 400);
    const saved = await post(backend.port, "/admin/api/settings", undefined, { extraPacks: { [laguna.offerId]: true } });
    assert.equal(saved.status, 200);
    assert.deepEqual(saved.body.extraPacks, { [laguna.offerId]: true });
    assert.equal((await as(backend.port, "/admin/api/shop")).body.extraPacks.find(({ offerId }) => offerId === laguna.offerId).enabled, true);

    const offer = await lagunaOf();
    assert.ok(offer);
    assert.equal(offer.displayAssetPath, laguna.displayAssetPath);
    const page = await open(backend.port, offer.appStoreId[1]);
    assert.equal(page.status, 200);
    assert.equal((await complete(backend.port, purchaseIdOf(page.body))).status, 200);
    const athena = await query(backend.port, player.accountId, player.token, "athena");
    for (const templateId of lagunaCosmetics) assert.ok(owns(athena, templateId), templateId);
    const core = await query(backend.port, player.accountId, player.token, "common_core");
    assert.equal(Object.values(core.items).filter((item) => item.templateId === "Currency:MtxPurchased").reduce((sum, item) => sum + item.quantity, 0), 500);
    // Once per account, as in its own season.
    assert.equal(await lagunaOf(), undefined);
    assert.equal((await open(backend.port, offer.appStoreId[1])).status, 409);

    // Switched off again, it leaves 12.21's catalog.
    const other = await userLogin(backend.port, "ExtraPackLate");
    assert.equal((await post(backend.port, "/admin/api/settings", undefined, { extraPacks: { [laguna.offerId]: false } })).body.extraPacks[laguna.offerId], undefined);
    assert.ok(!(await as(backend.port, "/fortnite/api/storefront/v2/catalog", other.token)).body.storefronts
      .find(({ name }) => name === "BRStarterKits")?.catalogEntries.some(({ offerId }) => offerId === laguna.offerId));
  } finally {
    backend.close();
  }
});

test("#563: DionVF's missing packs are listed, each from the first build whose data has all its items", () => {
  const firstBuild = (offerId) => extraPackBuilds(findRealMoneyOffer(offerId), changelists)[0];
  assert.deepEqual(Object.fromEntries(["core_bundle_br_frozenlegends", "core_bundle_br_fallenloveranger", "core_bundle_br_lavalegends",
    "core_bundle_br_inferno", "core_bundle_br_shadowsrising", "core_bundle_br_darkreflections", "core_bundle_br_batman", "core_bundle_br_p1000",
    "core_bundle_br_polarlegends"].map((offerId) => [offerId, firstBuild(offerId)])), {
    core_bundle_br_frozenlegends: "4629139",
    core_bundle_br_fallenloveranger: "5046157",
    core_bundle_br_lavalegends: v820,
    core_bundle_br_inferno: "5793395",
    core_bundle_br_shadowsrising: "6822798",
    core_bundle_br_darkreflections: "8456527",
    core_bundle_br_batman: "8723043",
    core_bundle_br_p1000: "8569414",
    core_bundle_br_polarlegends: "10708866"
  });
  for (const offer of extraPacks()) assert.ok(extraPackBuilds(offer, [v1221]).length === 1 || offer.season >= 12, `${offer.offerId} on 12.21`);
  // In their own season (8.30 was released after its day, so it sells at once), never where the data lacks its items.
  const lava = findRealMoneyOffer("core_bundle_br_lavalegends");
  assert.equal(inBuild("5793395", () => isOffered(lava, noProfile)), true);
  assert.equal(inBuild(v800, () => isOffered(lava, noProfile)), false);
});

// The details panel (StoreMain_RMT_OfferDetails, 11.20+) reads its text, rows and colours from the pack's display asset only
// (Core-Backend #563c). These are the packs whose own asset has them (ShortDescription, DetailsAttributes, DisclaimerText and the
// Upsell colours) in 12.41's paks (Season 15's: 15.00's), CUE4Parse dumps of each pack's FortMtxOfferData, with the asset's own heading text.
const panelTexts = {
  core_starter_br_s11: "Crash through waves of enemies with the Wavebreaker Pack.",
  core_bundle_br_darkfire: "Embrace your dark side, heat up the battle and slip into the shadows with the Darkfire Bundle.",
  core_starter_br_s12: "Keep the competition in your sights with the Iris Pack.",
  core_starter_br_s13: "Like a stinger, her fashion sense is always on point.",
  core_bundle_br_summerlegends: "Grab your tropical drink, apply suntan lotion and sport your favorite sunnies because it's time to chill with the Summer Legends!",
  core_bundle_br_derbydynamo: "Roll through the competition with the Derby Dynamo Challenge pack.",
  core_bundle_br_corruptedlegends: "What is your chaotic alignment? How will you balance the scales?",
  core_bundle_br_bassassin: "As a Bassassin, it pays to be cold-blooded.",
  core_bundle_br_frozenlegends: "Stay frosty this season with the Frozen Legends pack!",
  core_bundle_br_fallenloveranger: "Take on the challenges issued by the Fallen Love Ranger and earn up to 2,000 V-Bucks! ",
  core_bundle_br_lavalegends: "Bring the heat this season with the Lava Legends pack!",
  core_bundle_br_polarlegends: "Put the competition on ice with the Polar legends pack.",
  core_starter_br_s15: "Shine like a diamond with the Diamond Diva pack.",
  core_bundle_br_lastlaugh: "Genius comes in many forms - ",
  core_bundle_br_royaltywarriors: "Warriors can be formed for any reason, ",
  core_bundle_br_goldentouch: "The femme fatale that fortune favored.",
  core_bundle_br_frostlegends: "Winter's frostiest crew drifts into battle with the Frost Legends bundle."
};
test("#563c: every real-money pack whose own display asset has the details panel's text carries it, and no other pack invents one", () => {
  const packs = extraPacks().filter((offer) => offer.displayAssetPath);
  assert.ok(packs.length >= 24);
  for (const offer of packs) {
    const heading = panelTexts[offer.offerId];
    assert.equal(Boolean(offer.displayAssetDetails), Boolean(heading), `${offer.offerId} displayAssetDetails`);
    if (heading) assert.ok(offer.shortDescription?.includes(`Case="AllCaps">${heading}`), `${offer.offerId} heading`);
    else assert.equal(offer.shortDescription, undefined, `${offer.offerId} has no asset text`);
  }
  withPacks(Object.fromEntries(extraPacks().map(({ offerId }) => [offerId, true])), () => {
    const kits = inBuild(v1221, () => storefronts(noProfile, new Date(), { athena: noProfile, accountId: "acc", vbuckPacks: true }))
      .find(({ name }) => name === "BRStarterKits").catalogEntries;
    const text = (offerId) => kits.find((offer) => offer.offerId === offerId)?.shortDescription;
    // The asset's text where its asset has it; nothing Core made up for packs whose art has none (Dark Reflections, Cobalt).
    assert.equal(text("core_bundle_br_polarlegends"), findRealMoneyOffer("core_bundle_br_polarlegends").shortDescription);
    assert.equal(text("core_bundle_br_fallenloveranger"), findRealMoneyOffer("core_bundle_br_fallenloveranger").shortDescription);
    assert.equal(text("core_bundle_br_darkreflections"), "");
    assert.equal(text("core_starter_br_s7"), "");
  });
});

test("#564: the Bassassin pack's challenges come with its verified purchase, in the response's athena", async () => {
  const backend = await startBackend();
  try {
    const player = await userLogin(backend.port, "BassassinBuyer");
    await post(backend.port, "/admin/api/settings", undefined, { extraPacks: { core_bundle_br_bassassin: true } });
    await query(backend.port, player.accountId, player.token, "athena");
    await query(backend.port, player.accountId, player.token, "common_core");
    const offer = (await as(backend.port, "/fortnite/api/storefront/v2/catalog", player.token)).body.storefronts
      .find(({ name }) => name === "BRStarterKits").catalogEntries.find(({ offerId }) => offerId === "core_bundle_br_bassassin");
    const done = await complete(backend.port, purchaseIdOf((await open(backend.port, offer.appStoreId[1])).body));
    const verified = await send({ host: "127.0.0.1", port: backend.port, method: "POST",
      path: `/fortnite/api/game/v2/profile/${player.accountId}/client/VerifyRealMoneyPurchase?profileId=common_core&rvn=-1`,
      headers: { "User-Agent": agent1221, Authorization: `bearer ${player.token}`, "Content-Type": "application/json" } },
    JSON.stringify({ appStore: "EpicPurchasingService", appStoreId: offer.appStoreId[1], receiptId: done.body.receipt.TransactionId, receiptInfo: "" }));
    assert.equal(verified.status, 200);
    const athena = verified.body.multiUpdate?.find((update) => update.profileId === "athena");
    assert.ok(athena, "athena comes along");
    // Whole, or as the changes since the revision the client holds.
    const sent = athena.profileChanges.flatMap((change) => (change.changeType === "fullProfileUpdate" ? Object.values(change.profile.items)
      : change.changeType === "itemAdded" ? [change.item] : [])).map((item) => item.templateId.toLowerCase());
    assert.ok(sent.includes("athenacharacter:cid_722_athena_commando_m_teriyakifishassassin"), JSON.stringify(athena.profileChanges.map((c) => c.changeType)));
    assert.ok(sent.includes("challengebundleschedule:bundleschedule_styles_agentfishstick"));
    assert.ok(sent.some((templateId) => templateId.startsWith("challengebundle:") && templateId.includes("agentfishstick")), "its bundle");
    assert.ok(sent.some((templateId) => templateId.startsWith("quest:")), "its quests");
  } finally {
    backend.close();
  }
});
