import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { stateFiles } from "../src/backup/archive.js";
import { inBuild } from "../src/builds/context.js";
import { athenaCosmetics } from "../src/gamedata/athena.js";
import { storefronts } from "../src/store/catalog.js";
import { changeCommunityVoteOutfits, communityVoteRuntimeOptions, configureCommunityVotes, currentElection, withCommunityWinner, winnersStorefront } from "../src/store/communityvotes.js";
import { configureItemShop, itemShopOffers } from "../src/store/itemshop.js";
import { atMoment, get, post, send, startBackend, userLogin } from "./helpers.js";

// The item shop's Community Choice (Core-Backend #592, store/communityvotes.js).
const versions = { "9.41": "7609292", "10.20": "8456527", "10.30": "8569414", "10.40": "9380822", "11.00": "9603448", "11.10": "9901083", "11.21": "10481509",
  "12.00": "11556442", "13.40": "14113327", "14.00": "14211474", "14.10": "14312695", "14.20": "14354056" };
const seasonStarts = { 9: "2019-05-09", 10: "2019-08-01", 11: "2019-10-15", 12: "2020-02-20", 13: "2020-06-17", 14: "2020-08-27" };
const dayMs = 86400000;
const at = (iso) => new Date(`${iso}:00Z`);
const names = (election) => election?.candidates.map(({ title }) => title) ?? null;

// Runs with a setting, the season's shop on Epic's own days.
function withShop(mode, run, shop = {}, outfits = []) {
  configureItemShop(() => ({ mode: "fnbr", seasonStarts, ...shop }));
  configureCommunityVotes({ mode: () => mode, outfits: () => outfits });
  try {
    return run();
  } finally {
    configureItemShop(() => null);
    configureCommunityVotes();
  }
}
const election = (version, iso) => inBuild(versions[version], () => currentElection(at(iso)));

test("Epic's four votes are held on their days, on the builds that have the outfits and the vote", () => withShop("dates", () => {
  assert.deepEqual(names(election("10.40", "2019-09-12T00:00")), ["Bandolier", "Yee-Haw!", "Flytrap"]);
  assert.deepEqual(names(election("10.30", "2019-09-13T23:59")), ["Bandolier", "Yee-Haw!", "Flytrap"]);
  assert.deepEqual(names(election("10.40", "2019-09-26T12:00")), ["Ragsy", "Bash", "Brite Blaster"]);
  assert.deepEqual(names(election("11.10", "2019-11-06T12:00")), ["Bushranger", "Rustler", "Wake Rider"]);
  assert.deepEqual(names(election("11.21", "2019-11-26T12:00")), ["Riley", "Terns", "Stingray"]);
  assert.equal(new Date(election("10.40", "2019-09-12T09:00").ends).toISOString(), "2019-09-14T00:00:00.000Z");
  assert.equal(new Date(election("11.21", "2019-11-26T09:00").ends).toISOString(), "2019-11-27T00:00:00.000Z");
  for (const [version, iso] of [["10.20", "2019-09-12T12:00"], ["10.30", "2019-09-26T12:00"], ["11.00", "2019-11-06T12:00"], ["11.10", "2019-11-26T12:00"],
    ["10.40", "2019-09-11T23:59"], ["10.40", "2019-09-15T00:00"], ["14.20", "2020-09-26T12:00"]]) assert.equal(election(version, iso), null, `${version} ${iso}`);
}));

test("without a vote the shop is what it was: every day of the seasons without one, and with the setting off", () => {
  const same = (version, iso) => inBuild(versions[version], () => {
    const offers = itemShopOffers(at(iso));
    assert.equal(withCommunityWinner(offers, at(iso)), offers, `${version} ${iso}`);
  });
  withShop("dates", () => {
    for (const [version, first] of [["9.41", "2019-07-20"], ["12.00", "2020-02-20"], ["13.40", "2020-07-01"], ["14.20", "2020-09-20"]]) {
      for (let day = 0; day < 20; day++) same(version, new Date(Date.parse(first) + day * dayMs).toISOString().slice(0, 16));
    }
    same("10.40", "2019-09-12T12:00");
    assert.deepEqual(inBuild(versions["14.20"], () => communityVoteRuntimeOptions(at("2020-09-26T12:00"))), []);
    assert.deepEqual(inBuild(versions["11.21"], () => communityVoteRuntimeOptions(at("2019-11-20T12:00"))), []);
    assert.deepEqual(inBuild(versions["11.21"], () => communityVoteRuntimeOptions(at("2019-11-25T12:00"))), ["EnableCommunityVotingScreen=true"]);
  });
  withShop("off", () => { for (const iso of ["2019-09-12T12:00", "2019-09-14T12:00"]) same("10.40", iso); });
  withShop("dates", () => same("10.40", "2019-09-14T12:00"), { mode: "random" });
});

test("with no votes Epic's winner is sold on its day, in its own storefront alone", () => withShop("dates", () => {
  const fronts = (version, iso) => inBuild(versions[version], () => storefronts(null, at(iso)));
  const holding = (list, id) => list.filter(({ catalogEntries }) => catalogEntries.some(({ itemGrants }) => itemGrants[0]?.templateId.includes(id))).map(({ name }) => name);
  assert.deepEqual(holding(fronts("10.40", "2019-09-14T12:00"), "cid_131_"), [winnersStorefront]);
  assert.deepEqual(holding(fronts("11.21", "2019-11-27T12:00"), "cid_612_"), [winnersStorefront]);
  assert.deepEqual(holding(fronts("11.21", "2019-11-28T00:00"), "cid_612_"), []);
  assert.deepEqual(holding(fronts("10.20", "2019-09-14T12:00"), "cid_131_"), ["BRDailyStorefront"], "10.20 has no vote");
}));

test("always on, every season votes on three outfits the build has and the shop sold before, two days in three", () => withShop("on", () => {
  for (const [version, first] of [["12.00", "2020-02-20"], ["13.40", "2020-06-17"], ["14.00", "2020-08-27"], ["14.20", "2020-08-27"]]) {
    for (let cycle = 0; cycle < 12; cycle++) {
      const start = Date.parse(first) + cycle * 3 * dayMs;
      const on = (day) => inBuild(versions[version], () => currentElection(new Date(start + day * dayMs + 3600000)));
      const vote = on(0);
      const label = `${version} vote ${cycle}`;
      assert.equal(new Set(vote.candidates.map(({ offerId }) => offerId)).size, 3, label);
      assert.deepEqual([vote.start, vote.ends], [start, start + 2 * dayMs], label);
      assert.deepEqual([on(1).electionId, on(2).electionId], [vote.electionId, vote.electionId], label);
      inBuild(versions[version], () => {
        const cosmetics = athenaCosmetics();
        for (const { templateId, price } of vote.candidates) assert.ok(cosmetics[templateId]?.class === "AthenaCharacterItemDefinition" && price > 0, `${label} ${templateId}`);
        const sold = Object.values(itemShopOffers(new Date(start + 2 * dayMs))).flat().map(({ offerId }) => offerId);
        assert.ok(vote.candidates.every(({ offerId }) => !sold.includes(offerId)), `${label}: none on sale already`);
      });
    }
  }
  assert.ok(election("10.40", "2019-09-12T12:00").epic, "Epic's own go first");
  for (let hour = 0; hour < 73 * 24; hour += 12) {
    const now = new Date(Date.parse("2019-08-01") + hour * 3600000);
    const vote = inBuild(versions["10.40"], () => currentElection(now));
    if (vote && !vote.epic) assert.ok(vote.closes <= Date.parse("2019-09-12") || (vote.start >= Date.parse("2019-09-15") && vote.closes <= Date.parse("2019-09-26")) || vote.start >= Date.parse("2019-09-29"), now.toISOString());
  }
}));

test("a client votes once a day, the vote is counted and kept, and the most voted outfit is sold", () => atMoment("2019-11-06T10:00:00Z", async () => {
  const agent = (version) => `game=Fortnite, engine=UE4, build=++Fortnite+Release-${version}-CL-${versions[version]}`;
  let backend = await startBackend({ events: { seasonStarts }, communityVote: "nonsense" });
  const call = async (version, token, method, path, body) => {
    const res = await send({ host: "127.0.0.1", port: backend.port, method, path,
      headers: { "User-Agent": agent(version), Authorization: `bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) } }, body && JSON.stringify(body));
    return res;
  };
  const mcp = (version, { accountId, token }, command, body = {}, profile = "athena") =>
    call(version, token, "POST", `/fortnite/api/game/v2/profile/${accountId}/client/${command}?profileId=${profile}&rvn=-1`, body);
  const voteData = async (player, version = "11.21") => (await mcp(version, player, "QueryProfile")).body.profileChanges[0].profile.stats.attributes.vote_data;
  const channel = async (version, token) => (await call(version, token, "GET", "/fortnite/api/calendar/v1/timeline")).body.channels["community-votes"];
  try {
    let ann = await userLogin(backend.port, "VoteAnn");
    const bob = await userLogin(backend.port, "VoteBob");
    const { states: [{ state }], cacheExpire } = await channel("11.21", ann.token);
    assert.deepEqual([state.electionEnds, state.numWinners, state.winnerStateHours], ["2019-11-07T00:00:00.000Z", 1, 24]);
    assert.ok(Date.parse(cacheExpire) <= Date.parse(state.electionEnds));
    assert.deepEqual(state.candidates.map(({ itemGrants }) => itemGrants[0].templateId.split("_")[1]), ["611", "577", "607"]);
    assert.ok(state.candidates.every(({ offerId, prices }) => offerId && prices[0].finalPrice === 1200));
    const [, rustler, wakeRider] = state.candidates;
    assert.equal(await channel("11.00", ann.token), undefined);
    assert.equal(await channel("14.20", ann.token), undefined);

    const before = await voteData(ann);
    assert.deepEqual([before.electionId, before.votesRemaining, before.voteHistory, before.lastVoteGranted], [state.electionId, 1, {}, "2019-11-06T00:00:00.000Z"]);
    assert.equal((await mcp("11.21", ann, "ApplyVote", { offerId: "core_br_nothing" })).status, 400);
    const voted = await mcp("11.21", ann, "ApplyVote", { offerId: rustler.offerId });
    assert.equal(voted.status, 200, JSON.stringify(voted.body));
    const after = await voteData(ann);
    assert.deepEqual([after.votesRemaining, after.voteHistory[rustler.offerId].voteCount], [0, 1]);
    assert.equal((await mcp("11.21", ann, "ApplyVote", { offerId: wakeRider.offerId })).status, 400, "one vote a day");
    assert.equal((await mcp("11.10", bob, "ApplyVote", { offerId: rustler.offerId })).status, 200, "11.10 shares the vote");

    const shop = (await get(backend.port, "/admin/api/shop?season=11")).body;
    assert.equal(shop.communityVote, "dates");
    assert.deepEqual(shop.communityVoteNow.candidates.map(({ name, votes }) => [name, votes]), [["Bushranger", 0], ["Rustler", 2], ["Wake Rider", 0]]);

    backend = await backend.restart();
    assert.equal((await voteData(ann)).votesRemaining, 0, "kept over a restart");

    mock.timers.setTime(Date.parse("2019-11-07T01:00:00Z"));
    ann = await userLogin(backend.port, "VoteAnn"); // the old sign-in has run out
    assert.equal((await mcp("11.21", ann, "ApplyVote", { offerId: rustler.offerId })).status, 400, "the vote is over");
    const fronts = (await call("11.21", ann.token, "GET", "/fortnite/api/storefront/v2/catalog")).body.storefronts;
    assert.deepEqual(fronts.find(({ name }) => name === winnersStorefront).catalogEntries.map(({ offerId }) => offerId), [rustler.offerId]);
    assert.equal((await channel("11.21", ann.token)).states[0].state.electionId, state.electionId, "the winner's day");
    const bought = await mcp("11.21", ann, "PurchaseCatalogEntry", { offerId: rustler.offerId, purchaseQuantity: 1, currency: "MtxCurrency", currencySubType: "", expectedTotalPrice: 1200, gameContext: "" }, "common_core");
    assert.ok(!["errors.com.epicgames.modules.gamesubcatalog.catalog_out_of_date", "errors.com.epicgames.modules.gamesubcatalog.price_mismatch"].includes(bought.body.errorCode), JSON.stringify(bought.body.errorCode));

    mock.timers.setTime(Date.parse("2019-11-08T00:00:00Z"));
    ann = await userLogin(backend.port, "VoteAnn"); // the old sign-in has run out
    assert.equal(await channel("11.21", ann.token), undefined);
    assert.ok(!(await call("11.21", ann.token, "GET", "/fortnite/api/storefront/v2/catalog")).body.storefronts.some(({ name }) => name === winnersStorefront));

    for (const mode of ["on", "off"]) assert.equal((await post(backend.port, "/admin/api/settings", undefined, { communityVote: mode })).body.communityVote, mode);
    assert.equal((await post(backend.port, "/admin/api/settings", undefined, { communityVote: "nonsense" })).body.communityVote, "off");
    assert.ok(stateFiles.includes("communityvotes.json"));
  } finally {
    backend.close();
  }
}));

const bandolier = ["AthenaCharacter:cid_131_athena_commando_m_warpaint", 1111];
const flytrap = ["AthenaCharacter:cid_132_athena_commando_m_venus", 900];
const riley = ["AthenaCharacter:cid_612_athena_commando_f_streetopspink", 1200];

test("the host's outfits are voted on, filled up to three; a build that lacks one draws all three, and Epic's votes stay Epic's", () => {
  const always = (since) => [{ since, outfits: [bandolier, flytrap] }];
  const prices = (vote) => vote.candidates.map(({ templateId, price }) => [templateId, price]);
  const drawn = withShop("on", () => prices(election("14.20", "2020-08-28T12:00")));
  withShop("on", () => {
    const vote = election("14.20", "2020-08-28T12:00");
    assert.deepEqual(prices(vote).slice(0, 2), [bandolier, flytrap]);
    assert.equal(new Set(vote.candidates.map(({ offerId }) => offerId)).size, 3);
    const winner = inBuild(versions["14.20"], () => storefronts(null, at("2020-08-29T12:00"))).find(({ name }) => name === winnersStorefront);
    assert.deepEqual(winner.catalogEntries.map(({ prices: [{ finalPrice }] }) => finalPrice), [1111], "the first one, at the host's price");
    assert.equal(names(election("10.40", "2019-09-12T12:00"))[1], "Yee-Haw!");
  }, {}, always("1970-01-01T00:00:00.000Z"));
  withShop("on", () => {
    assert.ok(prices(election("11.21", "2019-10-16T12:00")).some(([id]) => id === riley[0]));
    const old = election("10.40", "2019-08-02T12:00");
    assert.equal(old.candidates.length, 3);
    assert.ok(!prices(old).some(([id]) => id === riley[0] || id === bandolier[0]), "10.40 hasn't Riley");
  }, {}, [{ since: "1970-01-01T00:00:00.000Z", outfits: [bandolier, riley] }]);
  withShop("on", () => {
    assert.deepEqual(prices(election("14.20", "2020-08-28T12:00")), drawn, "changed after the vote opened");
    assert.deepEqual(prices(election("14.20", "2020-08-30T12:00")).slice(0, 2), [bandolier, flytrap], "from the next one");
  }, {}, always("2020-08-28T10:00:00.000Z"));
});

test("changes to the outfits keep the one an open vote began with", () => {
  const now = Date.parse("2026-01-10T00:00:00Z");
  const change = (changes, outfits, days, mode = "on") => changeCommunityVoteOutfits(changes, outfits, mode, new Date(now + days * dayMs));
  const first = change([], [bandolier], 0, "dates");
  assert.deepEqual(first, [{ since: "1970-01-01T00:00:00.000Z", outfits: [bandolier] }], "no vote of Core's is on: at once");
  const second = change(first, [flytrap], 0);
  assert.equal(change(second, [flytrap], 1), second);
  const third = change(second, [], 1);
  assert.deepEqual(third.map(({ outfits }) => outfits), [[bandolier], [flytrap], []]);
  assert.deepEqual(change(third, [riley], 10).map(({ outfits }) => outfits), [[], [riley]], "votes long over need no outfits");
  assert.deepEqual(change(third, [], 0, "off"), []);
});

test("the panel takes up to three outfits the shop can sell, with prices, and keeps them over a restart", async () => {
  let backend = await startBackend();
  const save = (communityVoteOutfits) => post(backend.port, "/admin/api/settings", undefined, { communityVoteOutfits });
  const saved = async () => (await get(backend.port, "/admin/api/shop?season=14")).body.communityVoteOutfits;
  try {
    assert.deepEqual(await saved(), []);
    assert.equal((await save([[bandolier[0].toUpperCase().replace("ATHENACHARACTER", "AthenaCharacter"), 1111], flytrap])).status, 200);
    assert.deepEqual(await saved(), [bandolier, flytrap], "spelled as the data does");
    for (const wrong of ["x", [bandolier, bandolier], [bandolier, flytrap, riley, ["AthenaCharacter:cid_543_athena_commando_m_llamahero", 5]], [[bandolier[0], 0]], [[bandolier[0], 1.5]], [[bandolier[0], "800"]],
      [[bandolier[0], 100001]], [[bandolier[0]]], [["AthenaPickaxe:pickaxe_id_314_weepingwoodsmale1h", 800]], [["AthenaCharacter:cid_nothing", 800]], [["AthenaCharacter:cid_001_athena_commando_f_default", 800]]]) {
      assert.equal((await save(wrong)).status, 400, JSON.stringify(wrong));
    }
    assert.deepEqual(await saved(), [bandolier, flytrap]);
    backend = await backend.restart();
    assert.deepEqual(await saved(), [bandolier, flytrap]);
    assert.equal((await save(null)).status, 200);
    assert.deepEqual(await saved(), []);
  } finally {
    backend.close();
  }
});
