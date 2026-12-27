import { test } from "node:test";
import assert from "node:assert/strict";
import { isDeepStrictEqual } from "node:util";
import { inBuild } from "../src/builds/context.js";
import { buildVersions } from "../src/builds/detect.js";
import { isForeignTemplate } from "../src/gamedata/templates.js";
import { hasRandomLoadoutFlag, hasSavedLoadouts } from "../src/profiles/cosmeticlocker.js";
import { collectionsProfileBuild } from "../src/profiles/ids.js";
import { isVentures } from "../src/world/ventures.js";
import { dedicatedServerToken, post, send, startBackend, userLogin } from "./helpers.js";
import { authorizationOf, matchmakingClient } from "./matchmaking-client.js";
import { login } from "./xmpp-client.js";

// A player's evening on the newest build, played twice: by a new account and by one that comes from the build before it. The
// requests and their order are those of 13.40's client (Battle Royale) and 13.00's (Save the World), read from logs of theirs.
// EVENING_BUILD=<changelist> plays another build's, from Season X on, with those same requests.
const builds = Object.keys(buildVersions);
const newest = process.env.EVENING_BUILD ?? builds.at(-1);
const earlier = builds[builds.indexOf(newest) - 1];
// What a build has of the evening: 13.00's Quick Challenges beside its punch cards, the Fishing Collection, and Ventures.
const hasQuickChallenges = (build) => Number.parseInt(buildVersions[build], 10) >= 13;
const hasCollections = (build) => Number(build) >= collectionsProfileBuild;
const profilesOf = (build, profileIds) => profileIds.filter((profileId) => profileId !== "collections" || hasCollections(build));

// A game client: it keeps its profiles from the answers alone, as the game does, and notes in problems what a player would miss.
function client(backend, problems, build, { accountId, token }, name) {
  const version = buildVersions[build];
  const agent = `Fortnite/++Fortnite+Release-${version}-CL-${build} Windows/10.0.19041.1.768.64bit`;
  const profiles = new Map();
  const note = (what) => problems.push(`${version} ${name}: ${what}`);

  async function call(method, path, body, { bearer = token, allow = [], userAgent = agent, type = "application/json" } = {}) {
    const text = body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body);
    const response = await send({ host: "127.0.0.1", port: backend.port, method, path, headers: { "User-Agent": userAgent,
      ...(bearer ? { Authorization: `bearer ${bearer}` } : {}), ...(text === undefined ? {} : { "Content-Type": type, "Content-Length": Buffer.byteLength(text) }) } }, text);
    if (response.status >= 400 && !allow.includes(response.status)) note(`${response.status} ${method} ${path.split("?")[0]} ${JSON.stringify(response.body)?.slice(0, 300)}`);
    return response;
  }

  function apply(command, update) {
    const held = profiles.get(update.profileId);
    const [full] = update.profileChanges.filter(({ changeType }) => changeType === "fullProfileUpdate");
    if (held && update.profileRevision < held.revision) note(`${command}: ${update.profileId} went back from ${held.revision} to ${update.profileRevision}`);
    if (full) return profiles.set(update.profileId, { revision: update.profileRevision, commandRevision: update.profileCommandRevision, items: structuredClone(full.profile.items), stats: structuredClone(full.profile.stats.attributes) });
    // Changes of a profile it hasn't loaded (Battle Royale's lobby has no campaign) are left.
    if (!held) return;
    if (update.profileChanges.length && update.profileChangesBaseRevision !== held.revision) note(`${command}: ${update.profileId} changes from ${update.profileChangesBaseRevision}, held ${held.revision}`);
    for (const change of update.profileChanges) {
      const item = held.items[change.itemId];
      if (change.changeType === "itemAdded") held.items[change.itemId] = structuredClone(change.item);
      else if (change.changeType === "statModified") held.stats[change.name] = structuredClone(change.value);
      else if (!item) note(`${command}: ${change.changeType} for an item ${update.profileId} doesn't have`);
      else if (change.changeType === "itemRemoved") delete held.items[change.itemId];
      else if (change.changeType === "itemQuantityChanged") item.quantity = change.quantity;
      else if (change.changeType === "itemAttrChanged") item.attributes[change.attributeName] = structuredClone(change.attributeValue);
      else note(`${command}: change type ${change.changeType}`);
    }
    held.revision = update.profileRevision;
    held.commandRevision = update.profileCommandRevision;
  }

  // From 12.40 the rvn is the profile's command revision (profiles/session.js).
  async function command(name, profileId, body = {}, { rvn = profiles.get(profileId)?.commandRevision ?? -1, allow } = {}) {
    const response = await call("POST", `/fortnite/api/game/v2/profile/${accountId}/client/${name}?profileId=${profileId}&rvn=${rvn}`, body, { allow });
    if (response.status !== 200) return response;
    for (const update of [response.body, ...(response.body.multiUpdate ?? [])]) apply(name, update);
    return response;
  }

  // What the client holds is what a whole new query gives, and every item is one the build has.
  async function check(when) {
    for (const [profileId, held] of [...profiles]) {
      const mine = structuredClone(held);
      const answer = await command("QueryProfile", profileId, {}, { rvn: -1 });
      if (answer.status !== 200) continue;
      const now = profiles.get(profileId);
      for (const [kind, before, after] of [["stat", mine.stats, now.stats], ["item", mine.items, now.items]]) {
        for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
          if (isDeepStrictEqual(before[key], after[key])) continue;
          note(`${when}: ${profileId}'s ${kind} ${after[key]?.templateId ?? before[key]?.templateId ?? key}: held ${JSON.stringify(before[key])?.slice(0, 260)}, asked again ${JSON.stringify(after[key])?.slice(0, 260)}`);
        }
      }
      const unknown = inBuild(build, () => new Set(Object.values(now.items).map(({ templateId }) => templateId).filter((templateId) => isForeignTemplate(templateId))));
      if (unknown.size) note(`${when}: ${profileId} has items ${version} doesn't know: ${[...unknown].slice(0, 12).join(", ")}${unknown.size > 12 ? ` and ${unknown.size - 12} more` : ""}`);
    }
  }

  const items = (profileId, pattern = /./) => Object.entries(profiles.get(profileId)?.items ?? {}).filter(([, { templateId }]) => pattern.test(templateId)).map(([itemId, item]) => ({ itemId, ...item }));
  const vbucks = () => items("common_core", /^currency:mtx/i).reduce((sum, { quantity }) => sum + quantity, 0);
  const stats = (profileId) => profiles.get(profileId)?.stats ?? {};
  return { backend, problems, name, accountId, token, build, version, call, command, check, note, items, stats, vbucks };
}

async function logIn(player) {
  const { call, command, accountId, build, version } = player;
  await call("GET", `/fortnite/api/v2/versioncheck/Windows?version=%2B%2BFortnite%2BRelease-${version}-CL-${build}-Windows`);
  const files = (await call("GET", "/fortnite/api/cloudstorage/system")).body;
  for (const { uniqueFilename } of files) await call("GET", `/fortnite/api/cloudstorage/system/${uniqueFilename}`);
  await call("DELETE", "/account/api/oauth/sessions/kill?killType=OTHERS_ACCOUNT_CLIENT_SERVICE");
  await call("GET", `/account/api/public/account/${accountId}`);
  await call("GET", `/account/api/public/account/${accountId}/externalAuths`);
  await call("GET", `/account/api/public/account?accountId=${accountId}`);
  await call("POST", "/api/v1/user/setting", `accountId=${accountId}&settingKey=avatar`, { type: "application/x-www-form-urlencoded" });
  await call("POST", `/fortnite/api/game/v2/tryPlayOnPlatform/account/${accountId}?platform=PC`, {});
  await call("GET", "/lightswitch/api/service/bulk/status?serviceId=Fortnite");
  await call("GET", "/fortnite/api/game/v2/enabled_features");
  await call("GET", `/fortnite/api/cloudstorage/user/${accountId}`);
  await call("GET", `/content-controls/${accountId}`, undefined, { allow: [404] });
  for (const profileId of ["common_public", "common_core"]) await command("QueryProfile", profileId);
  await call("GET", "/fortnite/api/storefront/v2/keychain?numKeysDownloaded=0");
  await call("GET", `/fortnite/api/receipts/v1/account/${accountId}/receipts`);
  await call("GET", `/friends/api/v1/${accountId}/blocklist`);
  await call("GET", `/socialban/api/public/v1/${accountId}`);
  await call("GET", `/party/api/v1/Fortnite/user/${accountId}`);
}

async function enterLobby(player) {
  const { call, command, accountId } = player;
  await call("GET", "/content/api/pages/fortnite-game/");
  await call("GET", "/fortnite/api/calendar/v1/timeline");
  await call("GET", `/friends/api/v1/${accountId}/summary`);
  await call("GET", `/friends/api/v1/${accountId}/recent/fortnite`);
  await call("GET", `/friends/api/v1/${accountId}/settings`);
  await call("GET", `/presence/api/v1/_/${accountId}/settings/subscriptions`);
  await call("GET", `/party/api/v1/Fortnite/user/${accountId}/notifications/undelivered/count`);
  await call("GET", `/fortnite/api/game/v2/privacy/account/${accountId}`);
  await call("GET", `/presence/api/v1/_/${accountId}/last-online`);
  await call("GET", `/presence/api/v1/_/${accountId}/subscriptions`);
  await call("GET", `/presence/api/v1/Fortnite/${accountId}/subscriptions/nudged`);
  await call("GET", "/api/v1/Fortnite/get");
  player.catalog = (await call("GET", "/fortnite/api/storefront/v2/catalog")).body;
  for (const profileId of profilesOf(player.build, ["common_public", "common_core", "collections"])) await command("QueryProfile", profileId);
  await call("POST", `/fortnite/api/game/v2/chat/${accountId}/reserveGeneralChatRooms/Athena/pc`, {});
  for (const profileId of ["creative", "athena"]) await command("QueryProfile", profileId);
  await call("GET", `/api/v1/events/Fortnite/download/${accountId}?region=NAE&platform=Windows&teamAccountIds=${accountId}`);
  await call("GET", `/statsproxy/api/statsv2/account/${accountId}`);
  await command("ClientQuestLogin", "athena");
  await call("POST", `/presence/api/v1/Fortnite/${accountId}/subscriptions/broadcast`, {});
  const news = player.items("athena", /^(quest|challengebundle)/i).filter(({ attributes }) => attributes.sent_new_notification === false).map(({ itemId }) => itemId);
  if (news.length) await command("MarkNewQuestNotificationSent", "athena", { itemIds: news });
  await openGiftBoxes(player);
}

async function openGiftBoxes(player) {
  for (const { itemId } of player.items("common_core", /^giftbox:/i)) await player.command("RemoveGiftBox", "common_core", { giftBoxItemId: itemId });
}

const offersOf = (player, storefront) => player.catalog.storefronts.find(({ name }) => name === storefront)?.catalogEntries ?? [];
const priceOf = (offer) => offer.prices[0];

async function buy(player, offer, quantity = 1) {
  const { currencyType, currencySubType, finalPrice } = priceOf(offer);
  return player.command("PurchaseCatalogEntry", "common_core", { offerId: offer.offerId, purchaseQuantity: quantity, currency: currencyType,
    currencySubType, expectedTotalPrice: finalPrice * quantity, gameContext: "" });
}

// The Store tab: the pack's price, the purchase flow's page and what the client asks once it closes.
async function buyVbucks(player) {
  const { call, command, accountId } = player;
  const packs = offersOf(player, "CurrencyStorefront");
  await call("GET", `/catalog/api/shared/bulk/offers?${packs.map(({ appStoreId }) => `id=${encodeURIComponent(appStoreId[1])}`).join("&")}&returnItemDetails=false&country=US&locale=en`);
  await call("POST", "/priceengine/api/shared/offers/price", { accountId, calculateTax: false, lineOffers: packs.map(({ appStoreId }) => ({ offerId: appStoreId[1], quantity: 1 })), country: "US" });
  const pack = packs.find(({ devName, offerId }) => /13500/.test(devName + offerId)) ?? packs.at(-1);
  const { body: { code } } = await call("GET", "/account/api/oauth/exchange");
  const page = await call("GET", `/exchange?exchangeCode=${code}&redirectUrl=${encodeURIComponent(`http:///127.0.0.1:1/purchase?showNavigation=true&namespace=fn&offers=${pack.appStoreId[1]}`)}`, undefined, { bearer: null });
  const cookie = page.headers["set-cookie"]?.[0].split(";")[0];
  const form = await send({ host: "127.0.0.1", port: player.backend.port, path: page.headers.location, headers: { Cookie: cookie } });
  const purchaseId = /name="purchaseId" value="([^"]+)"/.exec(form.body)?.[1];
  if (!purchaseId) return player.note(`the purchase page ${form.status} has no purchase: ${String(form.body).slice(0, 200)}`);
  await call("POST", "/purchase/complete", `purchaseId=${encodeURIComponent(purchaseId)}`, { bearer: null, type: "application/x-www-form-urlencoded" });
  const receipts = (await call("GET", `/fortnite/api/receipts/v1/account/${accountId}/receipts`)).body;
  const before = player.vbucks();
  await command("VerifyRealMoneyPurchase", "common_core", receipts.at(-1));
  if (player.vbucks() <= before) player.note(`${pack.devName} gave no V-Bucks`);
}

const holds = (player, templateId) => player.items("athena").some((item) => item.templateId.toLowerCase() === templateId.toLowerCase());

async function shop(player, friend) {
  const { command, call, note, stats } = player;
  await buyVbucks(player);
  await openGiftBoxes(player);

  // Single items: a bundle (15.00's first day has Frozen Gear) lists no price, the client works it out of its dynamicBundleInfo.
  const front = [...offersOf(player, "BRWeeklyStorefront"), ...offersOf(player, "BRDailyStorefront")].filter((offer) => priceOf(offer)?.finalPrice > 0);
  const missingFrom = (someone) => ({ itemGrants }) => itemGrants.length > 0 && !itemGrants.some(({ templateId }) => holds(someone, templateId));
  const item = front.find(missingFrom(player));
  if (!item) note("the shop has nothing it doesn't own");
  else {
    const had = player.vbucks();
    await buy(player, item);
    if (player.vbucks() !== had - priceOf(item).finalPrice) note(`${item.offerId} cost ${had - player.vbucks()}`);
    if (missingFrom(player)(item)) note(`bought ${item.offerId} isn't in the locker`);
  }

  // The Battle Pass, unless the build before had the same one, then five tiers.
  const season = player.catalog.storefronts.find(({ name }) => /^BRSeason\d+$/.test(name)).catalogEntries;
  if (!stats("athena").book_purchased) await buy(player, season.find(({ devName }) => /BattlePass/i.test(devName)));
  if (!stats("athena").book_purchased) note("the Battle Pass isn't bought");
  await openGiftBoxes(player);
  const tier = stats("athena").book_level;
  await buy(player, season.find(({ devName }) => /SingleTier/i.test(devName)), 5);
  if (stats("athena").book_level !== tier + 5) note(`five tiers from ${tier} made ${stats("athena").book_level}`);
  await openGiftBoxes(player);
  await player.check("after the shop");
  if (!friend) return;

  const gift = front.find((offer) => offer.giftInfo?.bIsEnabled && missingFrom(friend)(offer));
  if (!gift) return note("the shop has nothing to gift");
  await call("GET", `/fortnite/api/storefront/v2/gift/check_eligibility/recipient/${friend.accountId}/offer/${encodeURIComponent(gift.offerId)}`);
  const { currencyType, currencySubType, finalPrice } = priceOf(gift);
  await command("GiftCatalogEntry", "common_core", { offerId: gift.offerId, currency: currencyType, currencySubType, expectedTotalPrice: finalPrice,
    gameContext: "Frontend.CatabaScreen", receiverAccountIds: [friend.accountId], giftWrapTemplateId: "GiftBox:GB_GiftWrap1", personalMessage: "For you" });
  for (const profileId of ["common_core", "athena"]) await friend.command("QueryProfile", profileId);
  if (!friend.items("common_core", /^giftbox:/i).length) friend.note("no gift box came");
  await openGiftBoxes(friend);
  if (missingFrom(friend)(gift)) friend.note(`the gift ${gift.offerId} isn't in the locker`);
  await friend.check("after a gift");
}

async function locker(player) {
  const { command, items, stats } = player;
  // Before 12.00 each slot is a stat of the profile, and from 12.21 a locker can be saved.
  const [lockerItem] = stats("athena").loadouts ?? [];
  const slot = (category, pattern, slotIndex = 0) => {
    const item = items("athena", pattern).at(-1);
    if (!lockerItem) return item && command("EquipBattleRoyaleCustomization", "athena", { slotName: category, itemToSlot: item.itemId, indexWithinSlot: slotIndex, variantUpdates: [] });
    return item && command("SetCosmeticLockerSlot", "athena", { lockerItem, category, itemToSlot: item.templateId, slotIndex, variantUpdates: [], optLockerUseCountOverride: -1 });
  };
  await command("MarkItemSeen", "athena", { itemIds: items("athena", /^athena/i).filter(({ attributes }) => attributes.item_seen === false).map(({ itemId }) => itemId) });
  await slot("Character", /^athenacharacter:/i);
  await slot("Pickaxe", /^athenapickaxe:/i);
  await slot("Glider", /^athenaglider:/i);
  await slot("Dance", /^athenadance:eid/i, 1);
  await slot("ItemWrap", /^athenaitemwrap:/i, -1);
  if (lockerItem) await command("SetCosmeticLockerBanner", "athena", { lockerItem, bannerIconTemplateName: "StandardBanner2", bannerColorTemplateName: "DefaultColor3" });
  else await command("SetBattleRoyaleBanner", "athena", { homebaseBannerIconId: "StandardBanner2", homebaseBannerColorId: "DefaultColor3" });
  await command("SetItemFavoriteStatusBatch", "athena", { itemIds: [items("athena", /^athenapickaxe:/i).at(-1).itemId], itemFavStatus: [true] });
  if (!inBuild(player.build, hasSavedLoadouts)) return;
  await command("CopyCosmeticLoadout", "athena", { sourceIndex: 0, targetIndex: 1, optNewNameForTarget: "PRESET 1" });
  if (!stats("athena").loadouts[1]) return player.note("the loadout wasn't saved");
  await command("SetCosmeticLockerName", "athena", { lockerItem: stats("athena").loadouts[1], name: "Evening" });
  await command("CopyCosmeticLoadout", "athena", { sourceIndex: 1, targetIndex: 0, optNewNameForTarget: "" });
  if (inBuild(player.build, hasRandomLoadoutFlag)) for (const random of [true, false]) await command("SetRandomCosmeticLoadoutFlag", "athena", { random });
}

async function befriend(one, two) {
  await one.call("POST", `/friends/api/v1/${one.accountId}/friends/${two.accountId}`, {});
  await two.call("POST", `/friends/api/v1/${two.accountId}/friends/${one.accountId}`, {});
  for (const { call, accountId, note } of [one, two]) {
    const { friends } = (await call("GET", `/friends/api/v1/${accountId}/summary`)).body;
    if (friends.length !== 1) note(`has ${friends.length} friends`);
  }
}

const parties = "/party/api/v1/Fortnite/parties";

// Each has a party of its own in the lobby; the follower takes the leader's invite.
async function makeParty(leader, follower) {
  const own = [];
  for (const player of [leader, follower]) {
    player.xmpp = await login(player.backend.port, player.accountId, player.token);
    const { body: { id } } = await player.call("POST", parties, { config: { join_confirmation: false, joinability: "OPEN", max_size: 16 },
      join_info: { connection: { id: player.xmpp.jid, meta: { "urn:epic:conn:platform_s": "WIN", "urn:epic:conn:type_s": "game" } }, meta: { "urn:epic:member:dn_s": player.name } },
      meta: { "urn:epic:cfg:party-type-id_s": "default", "urn:epic:cfg:build-id_s": `1:3:${player.build}` } });
    await player.call("PATCH", `${parties}/${id}/members/${player.accountId}/meta`, { delete: [], update: { "Default:FortCosmeticLoadout_j": "{}" }, revision: 0 });
    own.push(id);
  }
  const [party, left] = own;
  const playlist = JSON.stringify({ PlaylistData: { playlistName: "Playlist_DefaultDuo", tournamentId: "", eventWindowId: "", regionId: "NAE" } });
  await leader.call("PATCH", `${parties}/${party}`, { config: { joinability: "OPEN" }, meta: { delete: [], update: { "Default:PlaylistData_j": playlist } }, revision: 1 });
  await leader.call("POST", `${parties}/${party}/invites/${follower.accountId}?sendPing=true`, { "urn:epic:invite:platformdata_s": "" });
  await follower.call("DELETE", `${parties}/${left}/members/${follower.accountId}`);
  await follower.call("POST", `${parties}/${party}/members/${leader.accountId}/join`, { connection: { id: follower.xmpp.jid, meta: {} }, meta: { "urn:epic:member:dn_s": follower.name } });
  const { members } = (await follower.call("GET", `${parties}/${party}`)).body;
  if (members.length !== 2) follower.note(`the party has ${members.length} members`);
  await follower.call("POST", `/fortnite/api/game/v2/profile/${leader.accountId}/public/QueryPublicProfile?profileId=common_public&rvn=-1`, {});
  return party;
}

async function leaveParty(party, players) {
  for (const { call, accountId, xmpp } of players) {
    await call("DELETE", `${parties}/${party}/members/${accountId}`);
    xmpp.client.close();
  }
}

const sessions = "/fortnite/api/matchmaking/session";

// Core's gameserver: core posts as Core.dll does, command is the game's own dedicated_server request.
async function gameServer({ backend, problems, build }) {
  const host = client(backend, problems, build, await userLogin(backend.port, "CoreServer"), "server");
  const bearer = await dedicatedServerToken(backend.port);
  return { ...host,
    core: (path, body) => host.call("POST", path, body, { bearer, userAgent: "Core V2" }),
    command: (accountId, name, profileId, body = {}) => host.call("POST", `/fortnite/api/game/v2/profile/${accountId}/dedicated_server/${name}?profileId=${profileId}&rvn=-1`, body, { bearer }),
    openSession: async (attributes) => (await host.call("POST", sessions, { ownerId: host.accountId, ownerName: "CoreServer", serverName: "Core", serverAddress: "127.0.0.1", serverPort: 7777,
      maxPublicPlayers: 100, maxPrivatePlayers: 0, buildUniqueId: build, attributes })).body.id
  };
}

async function nextOf(connection, name) {
  for (;;) {
    const text = await connection.next();
    if (text === null) throw new Error(`matchmaking closed before ${name}: ${connection.closeCode()} ${connection.closeReason()}`);
    const message = JSON.parse(text);
    if (message.name === name) return message.payload;
  }
}

// From the players' tickets to the end of their match on a gameserver, which playMatch plays.
async function match(players, playlist, playMatch) {
  const [{ backend, build }] = players;
  const accountIds = players.map(({ accountId }) => accountId);
  const server = await gameServer(players[0]);
  const session = await server.openSession({ GAMEMODE_s: "FORTATHENA", REGION_s: "NA" });
  const tickets = "/fortnite/api/game/v2/matchmakingservice/ticket";
  const connections = [];
  const connect = async ({ body }) => connections.push(await matchmakingClient(backend.port, authorizationOf(body)));
  try {
    await connect(await server.call("GET", `${tickets}/session/${session}?bucketIds=${encodeURIComponent(`${build}:0:NA:**`)}&minPlayers=1&maxPlayers=100`));
    const [gameserver] = connections;
    await nextOf(gameserver, "Registered");
    for (const { call, accountId } of players) {
      await connect(await call("GET", `${tickets}/player/${accountId}?partyPlayerIds=${accountIds.join("%2C")}&bucketId=${encodeURIComponent(`${build}:0:NA:${playlist}`)}&player.platform=Windows`
        + "&player.subregions=VA%2COH&player.option.crossplayOptOut=false&player.option.splitScreen=false&party.WIN=true&input.KBM=true&player.input=KBM&player.option.microphoneEnabled=true&player.option.uiLanguage=en"));
    }
    const { matchId } = await nextOf(gameserver, "AssignMatch");
    gameserver.send(JSON.stringify({ name: "AssignMatchResult", payload: { matchId, result: "ready" } }));
    for (const connection of connections.slice(1)) await nextOf(connection, "Play");
    for (const { call, accountId } of players) {
      await call("GET", `${sessions}/${session}`);
      const { key } = (await call("GET", `/fortnite/api/game/v2/matchmaking/account/${accountId}/session/${session}`)).body;
      await call("POST", `${sessions}/${session}/join?accountId=${accountId}&sessionKey=${key}`, "");
    }
    const present = { publicPlayers: accountIds, privatePlayers: [] };
    await server.call("POST", `${sessions}/${session}/players`, present);
    await server.core("/fortnite/api/game/v2/matchmakingservice/warmup", { accountIds, phase: "Warmup", secondsLeft: 30 });
    await server.call("POST", `${sessions}/${session}/start`, "");
    await playMatch(server, matchId);
    await server.call("POST", `${sessions}/${session}/stop`, "");
    await server.call("DELETE", `${sessions}/${session}/players`, present);
    await server.call("DELETE", `${sessions}/${session}`);
  } finally {
    connections.forEach((connection) => connection.close());
  }
}

// Every objective of the quests, done many times over.
const progressOf = (quests) => quests.flatMap(({ attributes }) => Object.keys(attributes).filter((name) => name.startsWith("completion_"))
  .map((name) => ({ statName: name.slice("completion_".length), count: 100000, timestampOffset: 0 })));
const activeQuests = (player, profileId, pattern = /^quest:/i) => player.items(profileId, pattern).filter(({ attributes }) => attributes.quest_state === "Active");

// A Victory Royale that levels the players up, catches a fish and finishes a Quick Challenge and a punch card (from Season 15 a Milestone).
async function winDuos(players) {
  const evenings = players.map((player) => {
    const quests = [/^quest:.*_repeatable_/i, /^quest:.*(punchcard|_milestone_)/i].flatMap((pattern) => activeQuests(player, "athena", pattern).slice(0, 1));
    assert.ok(quests.length === 2 || !hasQuickChallenges(player.build), `${player.version}: a Quick Challenge and a punch card are open`);
    const { level, book_level: tier } = player.stats("athena");
    return { player, quests, level, tier };
  });
  await match(players, "playlist_defaultduo", async (server, matchId) => {
    for (const { player: { accountId, build }, quests } of evenings) {
      for (const profileId of profilesOf(build, ["athena", "collections"])) await server.command(accountId, "QueryProfile", profileId);
      if (hasCollections(build)) await server.core(`/fortnite/api/game/v2/profile/${accountId}/dedicated_server/BulkUpdateCollections?profileId=collections&rvn=-1`, { build: Number(build), items: [
        { category: "CollectableFish:Flopper", variant: "Fish.Flopper.Orange", contextTags: ["Athena.Location.POI.LazyLake"], properties: { length: 41.2, weight: 3 }, seenState: "NewlyCollected", count: 1 }] });
      await server.command(accountId, "UpdateQuests", "athena", { advance: progressOf(quests) });
    }
    const { results } = (await server.core("/fortnite/api/game/v2/battleroyale/recordresults", { playlistId: 10, matchId, countWins: true, results: players.map(({ accountId }) => ({
      accountId, place: 1, kills: 4, botKills: 1, secondsAlive: 1300, playersOutlived: 98, accoladeXp: 200000, restedXp: 0, sourceTags: [], accolades: [
        { templateId: "Accolades:AccoladeId_007_SearchChests", count: 5, medal: false },
        { templateId: "Accolades:AccoladeId_014_Elimination_Bronze", count: 1, medal: true }] })) })).body;
    for (const { player } of evenings) {
      const result = results.find(({ accountId }) => accountId === player.accountId);
      if (!(result?.levelsGained > 0)) player.note(`the match gave ${JSON.stringify(result)}`);
    }
  });
  for (const { player, quests, level, tier } of evenings) {
    const { command, call, note, items, stats } = player;
    for (const profileId of profilesOf(player.build, ["athena", "common_core", "collections"])) await command("QueryProfile", profileId);
    await command("ClientQuestLogin", "athena");
    for (const { itemId, templateId } of quests) {
      const quest = items("athena").find((item) => item.itemId === itemId);
      if (quest && quest.attributes.quest_state !== "Claimed") note(`${templateId} is ${quest.attributes.quest_state} after the match`);
    }
    if (!(stats("athena").level > level && stats("athena").book_level > tier)) note(`level ${level} to ${stats("athena").level}, tier ${tier} to ${stats("athena").book_level}`);
    if (hasCollections(player.build) && !items("collections").length) note("the catch isn't in the Fishing Collection");
    await openGiftBoxes(player);
    const won = (await call("GET", `/statsproxy/api/statsv2/account/${player.accountId}`)).body.stats;
    if (!Object.keys(won).some((name) => /placetop1.*defaultduo/i.test(name))) note("the win isn't in its stats");
    await player.check("after the match");
  }
}

async function enterSaveTheWorld(player) {
  const { call, command, accountId } = player;
  for (const profileId of ["campaign", "theater0", "outpost0", "metadata", "collection_book_people0", "collection_book_schematics0", "theater1", "theater2"]) await command("QueryProfile", profileId);
  player.world = (await call("GET", "/fortnite/api/game/v2/world/info")).body;
  for (const name of ["ClientQuestLogin", "ClaimLoginReward", "PopulatePrerolledOffers", "RefreshExpeditions", "GetMcpTimeForLogin", "SkipTutorial"]) await command(name, "campaign");
  await command("ClaimCollectedResources", "campaign", { collectorsToClaim: [] });
  await call("GET", "/fortnite/api/game/v2/homebase/allowed-name-chars");
  await call("GET", `/fortnite/api/game/v2/twitch/${accountId}`);
  await call("GET", `${sessions}/findPlayer/${accountId}`);
  await command("SetHomebaseName", "common_public", { homebaseName: `${player.name}base` });
}

// An X-Ray llama for V-Bucks, then every pack held: one of each kind by itself, the rest at once.
async function openLlamas(player) {
  const { command, items, note } = player;
  const llama = offersOf(player, "CardPackStorePreroll").find((offer) => priceOf(offer).currencyType === "MtxCurrency");
  if (!llama) note("no llama for V-Bucks");
  else if (!(await buy(player, llama)).body.notifications?.[0]?.lootResult?.items.length) note(`${llama.offerId} gave nothing`);
  const packs = items("campaign", /^cardpack:/i);
  const first = packs.filter(({ templateId }, index) => packs.findIndex((pack) => pack.templateId === templateId) === index);
  for (const { itemId, templateId } of first) {
    const { body } = await command("OpenCardPack", "campaign", { cardPackItemId: itemId, selectionIdx: 0 });
    if (!body.notifications?.some(({ type }) => type === "cardPackResult")) note(`${templateId} opened without a result`);
  }
  const rest = items("campaign", /^cardpack:/i).map(({ itemId }) => itemId);
  if (rest.length) await command("OpenCardPackBatch", "campaign", { cardPackItemIds: rest });
}

async function collectQuests({ command, items }) {
  for (const { itemId, attributes } of items("campaign", /^quest:/i)) {
    if (attributes.quest_state === "Completed") await command("ClaimQuestReward", "campaign", { questId: itemId, selectedRewardIndex: 0 });
  }
}

const noChanges = { baseCommandRevision: 0, addRequests: [], removeRequests: [], changeQuantityRequests: [], changeAttributesRequests: [], changeStatRequests: [] };

// A won mission with an alert in a theater whose backpack is profileId, and what the lobby shows after it. Returns the
// notifications of the alert's claim.
async function playMission(player, { uniqueId: theaterId }, profileId) {
  const { accountId, world, command, items, note } = player;
  const alert = world.missionAlerts.find((entry) => entry.theaterId === theaterId).availableMissionAlerts.at(-1);
  const mission = world.missions.find((entry) => entry.theaterId === theaterId).availableMissions.find(({ tileIndex }) => tileIndex === alert.tileIndex);
  const server = await gameServer(player);
  const session = await server.openSession({ GAMEMODE_s: "FORTPVE",
    ZONEINSTANCEID_s: JSON.stringify({ worldId: "", theaterId, theaterMissionId: mission.missionGuid, theaterMissionAlertId: alert.missionAlertGuid, zoneThemeClass: "" }) });
  for (const id of ["campaign", "common_core", "common_public", "metadata", profileId, "outpost0"]) await server.command(accountId, "QueryProfile", id);
  await server.command(accountId, "LockProfiles", profileId);
  await server.command(accountId, "InitializeTheater", profileId);
  // A save names the revision of the server's own copy of the backpack.
  const { profileCommandRevision: baseCommandRevision } = (await server.command(accountId, "QueryProfile", profileId)).body;
  await server.command(accountId, "UpdateQuests", "campaign", { advance: progressOf(activeQuests(player, "campaign").slice(0, 12)) });
  const update = { accountId, theaterNum: Number(profileId.at(-1)), outpostNum: 0, outpostItemUpdate: noChanges };
  await server.command(accountId, "BatchUpdatePlayers", profileId, { updates: [{ ...update, questObjectiveUpdates: [], theaterItemUpdate: { ...noChanges, baseCommandRevision,
    addRequests: [{ itemId: "0A1B2C3D-4E5F-6071-8293-000000000001", templateId: "WorldItem:wooditemdata", quantity: 40, attributes: { level: 1 } }] } }] });
  await server.command(accountId, "EndMatch", "campaign", { matchmakingSessionId: session, missionName: "MissionInfo_Fighting", missionStatus: "Succeeded", difficultyIncreaseTier: 0, playersAndMatchEndData: [{
    ...update, theaterItemUpdate: noChanges, advance: [], earnedBadgeData: [{ templateId: "Badge:mbid_combat", count: 1 }], earnedItemCaches: [], totalScore: 6000, bCriticalMatchBonus: false, numMissionPoints: 600,
    outpostId: "", outpostInfo: { placedBuildings: [], accountsWithEditPermission: [] }, deployableBaseItemId: "", cloudSaveInfo: { saveFileVersion: 0, savedRecords: [] }, lockCode: "" }] });
  await server.command(accountId, "UnlockProfiles", profileId);
  await server.call("DELETE", `${sessions}/${session}`);

  for (const id of ["campaign", profileId, "outpost0", "common_core"]) await command("QueryProfile", id);
  if (!items(profileId, /wooditemdata/i).length) note(`${profileId} lost the mission's wood`);
  const { body } = await command("ClaimMissionAlertRewards", "campaign");
  if (!body.notifications?.some(({ type }) => type === "missionAlertComplete")) note("the mission alert gave nothing");
  await openLlamas(player);
  await collectQuests(player);
  await player.check("after a mission");
  return body.notifications ?? [];
}

async function levelHero(player) {
  const { command, items, note } = player;
  await post(player.backend.port, `/admin/api/accounts/${player.accountId}/grant`, undefined, { templateId: "AccountResource:heroxp", quantity: 10000 });
  await command("QueryProfile", "campaign");
  const { itemId, attributes: { level } } = items("campaign", /^hero:.*_t01$/i).find(({ attributes }) => attributes.level < 7);
  await command("UpgradeItem", "campaign", { targetItemId: itemId });
  await command("UpgradeItemBulk", "campaign", { targetItemId: itemId, desiredLevel: level + 3, desiredTier: "", conversionRecipeIndexChoice: 0 });
  const now = items("campaign").find((item) => item.itemId === itemId).attributes.level;
  if (now !== level + 3) note(`a hero levelled from ${level} to ${now}`);
}

async function saveTheWorld(player) {
  await enterSaveTheWorld(player);
  await openLlamas(player);
  await collectQuests(player);
  await levelHero(player);
  const { theaters } = player.world;
  await playMission(player, theaters.find(({ displayName }) => displayName.en === "Stonewood"), "theater0");
  const ventures = theaters.find(({ uniqueId }) => isVentures(uniqueId));
  if (!ventures) return;
  const claimed = await playMission(player, ventures, "theater2");
  if (!claimed.some(({ type }) => type === "phoenixLevelUp")) player.note("no Venture level reached");
}

test("a new player's evening and one's who comes from the build before: nothing refused, unknown or lost", async () => {
  const backend = await startBackend({ matchmakingGatherMs: 100 });
  const problems = [];
  const start = async (build, name, account) => {
    const player = client(backend, problems, build, account, name);
    await logIn(player);
    await enterLobby(player);
    await player.check("the lobby");
    return player;
  };
  try {
    await post(backend.port, "/admin/api/settings", undefined, { giftingFriendDays: 0 });
    const account = await userLogin(backend.port, "Returning");
    const before = await start(earlier, "Returning", account);
    await shop(before);
    await locker(before);
    await winDuos([before]);
    await enterSaveTheWorld(before);
    await openLlamas(before);

    const fresh = await start(newest, "New", await userLogin(backend.port, "New"));
    const returning = await start(newest, "Returning", account);
    await befriend(fresh, returning);
    await shop(fresh, returning);
    await shop(returning, fresh);
    await locker(fresh);
    await locker(returning);
    const party = await makeParty(fresh, returning);
    await winDuos([fresh, returning]);
    await leaveParty(party, [returning, fresh]);
    await saveTheWorld(fresh);
    await saveTheWorld(returning);

    // The next logins, and the older build's once more.
    await start(newest, "New", fresh);
    await start(newest, "Returning", account);
    await start(earlier, "Returning", account);
    assert.deepEqual(problems, []);
  } finally {
    backend.close();
  }
});
