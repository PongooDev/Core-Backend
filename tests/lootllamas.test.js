import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inBuild } from "../src/builds/context.js";
import { rollContents } from "../src/cardpacks/contents.js";
import { startingQuests } from "../src/gamedata/quests.js";
import { grantQuest, questIdOf } from "../src/profiles/quests.js";
import { openSession } from "../src/profiles/session.js";
import { createProfileStore } from "../src/profiles/store.js";
import { lootLlamaVoucherMissing } from "../src/profiles/lootllamas.js";
import { clientQuestLogin } from "../src/services/mcp/commands/ClientQuestLogin.js";
import { worldInfo } from "../src/world/theaters.js";
import { dedicatedServerToken, get, post, startBackend, userLogin } from "./helpers.js";

// CoreV2 #156: after the first storm shield defense, "Loot Llamas" (HomebaseOnboardingAfterOutpost) locks the front end
// to the Loot tab, which then shows only the Mini Reward Llama offer, and only to a holder of Voucher_BasicPack.
const route = (kind, accountId, name) => `/fortnite/api/game/v2/profile/${accountId}/${kind}/${name}?profileId=profile0&rvn=-1`;
const stats = (...names) => names.map((statName) => ({ statName, count: 1 }));
const onboarding = stats("hbonboarding_completezone", "hbonboarding_watchsatellitecine", "hbonboarding_namehomebase");
const firstLeg = stats("custom_supplydropreceived", "custom_deployoutpost", "complete_outpost_1_1");
const voucher = "AccountResource:voucher_basicpack";

async function player(backend, name) {
  const { token, accountId } = await userLogin(backend.port, name);
  const dedicated = await dedicatedServerToken(backend.port);
  const client = (command, body = {}) => post(backend.port, route("client", accountId, command), token, body);
  const gameserver = (command, body) => post(backend.port, route("dedicated_server", accountId, command), dedicated, body);
  const items = async () => Object.entries((await client("QueryProfile")).body.profileChanges[0].profile.items);
  const held = async (templateId) => (await items()).filter(([, item]) => item.templateId === templateId)
    .reduce((total, [, item]) => total + item.quantity, 0);
  const quest = async () => (await items()).find(([, item]) => item.templateId === "Quest:homebaseonboardingafteroutpost")?.[1];
  // The client claims the defense's quest (its shotgun and V-Bucks), whose hidden reward is Loot Llamas.
  const claimDefense = async () => {
    const [questId] = (await items()).find(([, item]) => item.templateId === "Quest:outpostquest_t1_l1");
    assert.equal((await client("ClaimQuestReward", { questId, selectedRewardIndex: -1 })).status, 200);
  };
  return { token, accountId, client, gameserver, items, held, quest, claimDefense };
}

test("a defense won without its rewards still leaves the Loot Llamas step a Mini Reward Llama to redeem and open", async () => {
  const backend = await startBackend();
  try {
    const p = await player(backend, "LootLlamas");
    assert.equal(await p.held(voucher), 0);
    await p.gameserver("UpdateQuests", { advance: onboarding });
    // No game session, so no mission and no rewards: the voucher Epic's defense gave never comes.
    await p.gameserver("EndPrimaryMission", { matchmakingSessionId: "", missionName: "m", missionStatus: "Succeeded", advance: firstLeg });
    await p.claimDefense();

    const quest = await p.quest();
    assert.equal(quest.attributes.quest_state, "Active");
    assert.equal(quest.attributes.completion_open_card_pack, 0);
    assert.equal(await p.held(voucher), 1);
    assert.equal(await p.held(voucher), 1, "given once");

    const offers = (await get(backend.port, "/fortnite/api/storefront/v2/catalog", p.token)).body.storefronts
      .find((storefront) => storefront.name === "CardPackStore").catalogEntries;
    const mini = offers.find((offer) => offer.prices[0].currencySubType === voucher);
    const bought = await p.client("PurchaseCatalogEntry", { offerId: mini.offerId, purchaseQuantity: 1, currency: "GameItem",
      currencySubType: voucher, expectedPrice: 1 });
    assert.equal(bought.status, 200);
    const [{ itemGuid }] = bought.body.notifications[0].lootResult.items;
    // Bought but not opened yet: the llama is the way to finish, so no second voucher.
    assert.equal(await p.held(voucher), 0);

    assert.equal((await p.client("OpenCardPack", { cardPackItemId: itemGuid, selectionIdx: 0 })).status, 200);
    assert.equal((await p.quest()).attributes.completion_open_card_pack, 1);
    assert.equal(await p.held(voucher), 0, "the step is done: nothing more is given");
  } finally {
    backend.close();
  }
});

test("a defense won with its rewards gives the one voucher, through the rewards screen", async () => {
  const backend = await startBackend();
  try {
    const server = await userLogin(backend.port, "LootLlamaServer");
    const p = await player(backend, "LootLlamasWon");
    const info = (await get(backend.port, "/fortnite/api/game/v2/world/info", p.token)).body;
    const stonewood = info.missions.find(({ availableMissions }) => availableMissions.some(({ missionGenerator }) => /TheOutpost_PvE_01/.test(missionGenerator)));
    const mission = stonewood.availableMissions.find(({ missionGenerator }) => /TheOutpost_PvE_01/.test(missionGenerator));
    assert.ok(mission.missionRewards.items.some(({ itemType }) => itemType === "CardPack:zcp_voucher_basicpack"));
    const zone = { worldId: "", theaterId: stonewood.theaterId, theaterMissionId: mission.missionGuid, theaterMissionAlertId: "", zoneThemeClass: "" };
    const registered = await post(backend.port, "/fortnite/api/matchmaking/session", server.token, {
      ownerId: server.accountId, ownerName: "LootLlamaServer", serverName: "Core-1", serverAddress: "127.0.0.1", serverPort: 7777,
      maxPublicPlayers: 4, maxPrivatePlayers: 0, buildUniqueId: "595160781",
      attributes: { ZONEINSTANCEID_s: JSON.stringify(zone), GAMEMODE_s: "FORTPVE" }
    });

    await p.gameserver("UpdateQuests", { advance: onboarding });
    await p.gameserver("EndPrimaryMission", { matchmakingSessionId: registered.body.id, missionName: "m", missionStatus: "Succeeded", advance: firstLeg });
    // The rewards screen opens the mission's packs before the defense's quest is claimed: its voucher is the one.
    const packs = (await p.items()).filter(([, item]) => item.templateId.startsWith("CardPack:zcp_")).map(([itemId]) => itemId);
    assert.equal((await p.client("OpenCardPackBatch", { cardPackItemIds: packs })).status, 200);
    assert.equal(await p.held(voucher), 1);
    await p.claimDefense();
    assert.equal((await p.quest()).attributes.quest_state, "Active");
    assert.equal(await p.held(voucher), 1, "no voucher of Core's as well");
  } finally {
    backend.close();
  }
});

// Core-Launcher #16 (1.1): back from the storm shield the client claims the defense's quest without opening the
// mission's packs, so ZCP_Voucher_BasicPack waited while the locked Loot tab, with no voucher, showed nothing. The claim
// that starts Loot Llamas opens that pack for its voucher, so the claim's own answer has it and the Mini Reward Llama offer.
test("claiming the defense with its voucher pack unopened gives that pack's voucher at once, and only once", async () => {
  const backend = await startBackend();
  try {
    const server = await userLogin(backend.port, "LootLlamaServer11");
    const p = await player(backend, "LootLlamasCert");
    const info = (await get(backend.port, "/fortnite/api/game/v2/world/info", p.token)).body;
    const stonewood = info.missions.find(({ availableMissions }) => availableMissions.some(({ missionGenerator }) => /TheOutpost_PvE_01/.test(missionGenerator)));
    const mission = stonewood.availableMissions.find(({ missionGenerator }) => /TheOutpost_PvE_01/.test(missionGenerator));
    const zone = { worldId: "", theaterId: stonewood.theaterId, theaterMissionId: mission.missionGuid, theaterMissionAlertId: "", zoneThemeClass: "" };
    const registered = await post(backend.port, "/fortnite/api/matchmaking/session", server.token, {
      ownerId: server.accountId, ownerName: "LootLlamaServer11", serverName: "Core-1", serverAddress: "127.0.0.1", serverPort: 7777,
      maxPublicPlayers: 4, maxPrivatePlayers: 0, buildUniqueId: "595160781",
      attributes: { ZONEINSTANCEID_s: JSON.stringify(zone), GAMEMODE_s: "FORTPVE" }
    });

    await p.gameserver("UpdateQuests", { advance: onboarding });
    await p.gameserver("EndPrimaryMission", { matchmakingSessionId: registered.body.id, missionName: "m", missionStatus: "Succeeded", advance: firstLeg });
    const [questId] = (await p.items()).find(([, item]) => item.templateId === "Quest:outpostquest_t1_l1");
    const claimed = await p.client("ClaimQuestReward", { questId, selectedRewardIndex: -1 });
    assert.equal(claimed.status, 200);
    const changes = claimed.body.profileChanges;
    const added = changes.filter((change) => change.changeType === "itemAdded").map(({ item }) => item.templateId);
    assert.ok(added.includes(voucher) || changes.some((change) => change.changeType === "fullProfileUpdate"
      && Object.values(change.profile.items).some((item) => item.templateId === voucher)), "the claim's answer has the voucher");

    assert.equal(await p.held(voucher), 1);
    assert.equal(await p.held("CardPack:zcp_voucher_basicpack"), 0, "opened for it");
    assert.equal(await p.held("CardPack:zcp_heroxp_outpost_theater1"), 1, "the defense's other pack still waits");
    // The next login's pending Mission packs: no second voucher.
    const packs = (await p.items()).filter(([, item]) => item.templateId.startsWith("CardPack:zcp_")).map(([itemId]) => itemId);
    assert.equal((await p.client("OpenCardPackBatch", { cardPackItemIds: packs })).status, 200);
    assert.equal(await p.held(voucher), 1);
    assert.equal((await p.quest()).attributes.completion_open_card_pack, 0, "opening the voucher pack is not redeeming the llama");
  } finally {
    backend.close();
  }
});

test("5.10 retired Loot Llamas: no new account starts with it, and it earns no voucher", () => {
  const quest = "homebaseonboardingafteroutpost";
  for (const build of ["4240749", "5046157", "9380822", "13498980", "13777676", "13884634"]) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-lootllamas-"));
    try {
      inBuild(build, () => {
        assert.deepEqual(startingQuests(), ["homebaseonboarding"], build);
        const session = openSession(createProfileStore(dir), "llama");
        const tracker = session.profile("profile0");
        const held = () => Object.values(tracker.profile.items).filter((item) => questIdOf(item) === quest);
        const login = () => clientQuestLogin({ session, notifications: [], profileId: "profile0" });
        login();
        assert.equal(held().length, 0, build);
        grantQuest(tracker, quest);
        assert.equal(lootLlamaVoucherMissing(tracker.profile), false, build);
        login();
        assert.equal(held().length, 1, `${build}: one an earlier login gave stays`);
        // The first Mini Reward Llama comes with the first defense's own rewards.
        const defense = worldInfo(new Date()).missions.flatMap(({ availableMissions }) => availableMissions)
          .find(({ missionRewards }) => missionRewards.tierGroupName === "Outpost_Select_Theater1");
        const pack = defense?.missionRewards.items.find(({ itemType }) => /zcp_voucher_basicpack/i.test(itemType));
        assert.ok(pack, `${build}: the first defense gives a Mini Reward Llama`);
        assert.deepEqual(rollContents(pack.itemType).map(({ templateId, quantity }) => [templateId, quantity]), [[voucher, 1]]);
      });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  }
});
