import { mock, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { stateFiles } from "../src/backup/archive.js";
import { inBuild } from "../src/builds/context.js";
import { athenaCosmetics } from "../src/gamedata/athena.js";
import { storefronts } from "../src/store/catalog.js";
import { changeCommunityVoteOutfits, communityVoteRuntimeOptions, configureCommunityVotes, currentElection, pickedOutfitsState, withCommunityWinner, winnersStorefront } from "../src/store/communityvotes.js";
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

test("a damaged communityvotes.json costs the votes, not the shop and the profiles", () => atMoment("2019-11-06T10:00:00Z", async () => {
  let backend = await startBackend({ events: { seasonStarts } });
  try {
    const file = path.join(backend.dataDir, "communityvotes.json");
    backend = await backend.restart({ beforeStart: () => fs.writeFileSync(file, "\0".repeat(64)) });
    const { accountId, token } = await userLogin(backend.port, "VoteDamaged");
    const call = (method, url, body) => send({ host: "127.0.0.1", port: backend.port, method, path: url, headers: { Authorization: `bearer ${token}`,
      "User-Agent": `game=Fortnite, engine=UE4, build=++Fortnite+Release-11.21-CL-${versions["11.21"]}`, "Content-Type": "application/json" } }, body);
    const profile = await call("POST", `/fortnite/api/game/v2/profile/${accountId}/client/QueryProfile?profileId=athena&rvn=-1`, "{}");
    assert.equal(profile.status, 200, JSON.stringify(profile.body));
    assert.equal(profile.body.profileChanges[0].profile.stats.attributes.vote_data.votesRemaining, 1);
    assert.equal((await call("GET", "/fortnite/api/storefront/v2/catalog")).status, 200);
    assert.equal(fs.readdirSync(backend.dataDir).filter((name) => name.startsWith("communityvotes.json.damaged-")).length, 1);
  } finally {
    backend.close();
  }
}));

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
  assert.notDeepEqual(drawn.slice(0, 2), [bandolier, flytrap]);
});

test("picking other outfits opens a new vote at once, without the old one's votes and winner", () => {
  const cast = {};
  const store = { counts: (id) => cast[id] ?? {}, of: () => ({}) };
  const run = (since, outfits, check) => withShop("on", () => {
    configureCommunityVotes({ mode: () => "on", outfits: () => (since ? [{ since, outfits }] : []), store });
    return check();
  });
  const iso = (time) => new Date(time).toISOString().slice(0, 16);
  const winners = (now) => inBuild(versions["14.20"], () => withCommunityWinner(itemShopOffers(at(now)), at(now)))[winnersStorefront]?.map(({ templateId }) => templateId);
  // The season's first vote is on from 27 to 29 August; its winner is sold on the 29th.
  const old = run(null, [], () => election("14.20", "2020-08-28T10:00"));
  cast[old.electionId] = { [old.candidates[1].offerId]: 9 };
  assert.deepEqual(run(null, [], () => winners("2020-08-29T09:00")), [old.candidates[1].templateId]);
  for (const [since, ends] of [["2020-08-28T10:00", "2020-08-30T00:00"], ["2020-08-29T10:00", "2020-08-31T00:00"]]) {
    run(`${since}:00.000Z`, [bandolier, flytrap], () => {
      const vote = election("14.20", since);
      assert.deepEqual([iso(vote.start), iso(vote.ends)], [since, ends], "from now to the end of the next shop day");
      assert.deepEqual(vote.candidates.slice(0, 2).map(({ templateId, price }) => [templateId, price]), [bandolier, flytrap]);
      assert.notEqual(vote.electionId, old.electionId);
      assert.equal(winners(since), undefined, "the old winner is off sale");
      assert.deepEqual(winners(ends), [bandolier[0]]);
      cast[vote.electionId] = { [vote.candidates[1].offerId]: 1 };
      assert.deepEqual(winners(ends), [flytrap[0]], "the new vote's own winner");
      const next = election("14.20", iso(vote.ends + dayMs));
      assert.deepEqual([next.start, next.ends], [vote.ends + dayMs, vote.ends + 3 * dayMs], "the next one after its winner's day");
      assert.equal(election("14.20", "2020-08-27T10:00").electionId === vote.electionId, false);
    });
  }
  // Epic's own vote isn't cut short.
  run("2019-09-12T10:00:00.000Z", [bandolier], () => {
    assert.ok(election("10.40", "2019-09-12T12:00").epic);
    assert.equal(inBuild(versions["10.40"], () => pickedOutfitsState(at("2019-09-12T12:00"))), "epic");
    assert.equal(inBuild(versions["14.20"], () => pickedOutfitsState(at("2020-09-20T12:00"))), "open");
    assert.equal(inBuild(versions["12.00"], () => pickedOutfitsState(at("2020-03-20T12:00"))), "open");
  });
  run("2019-08-02T12:00:00.000Z", [riley], () => assert.equal(inBuild(versions["10.40"], () => pickedOutfitsState(at("2019-08-02T12:00"))), "missing"));
});

test("a new price, or the outfits as they were, opens no new vote; switching \"on\" does", () => {
  const [first, later] = [new Date("2026-01-10T10:00:00Z"), new Date("2026-01-11T10:00:00Z")];
  const kept = changeCommunityVoteOutfits([], [bandolier], false, first);
  assert.deepEqual(kept, [{ since: first.toISOString(), outfits: [bandolier] }]);
  assert.deepEqual(changeCommunityVoteOutfits(kept, [[bandolier[0], 5]], false, later), [{ since: first.toISOString(), outfits: [[bandolier[0], 5]] }]);
  assert.deepEqual(changeCommunityVoteOutfits(kept, [bandolier, flytrap], false, later), [{ since: later.toISOString(), outfits: [bandolier, flytrap] }]);
  assert.deepEqual(changeCommunityVoteOutfits(kept, [], false, later), [{ since: later.toISOString(), outfits: [] }]);
  assert.deepEqual(changeCommunityVoteOutfits(kept, undefined, true, later), [{ since: later.toISOString(), outfits: [bandolier] }]);
  assert.deepEqual(changeCommunityVoteOutfits([], [], false, later), []);
});

test("a player who voted gets the new vote with the host's outfits at the next request", () => atMoment("2020-08-28T10:00:00Z", async () => {
  const backend = await startBackend({ events: { seasonStarts } });
  try {
    const player = await userLogin(backend.port, "VoteCat");
    const call = (method, path, body) => send({ host: "127.0.0.1", port: backend.port, method, path, headers: { Authorization: `bearer ${player.token}`,
      "User-Agent": `game=Fortnite, engine=UE4, build=++Fortnite+Release-14.10-CL-${versions["14.10"]}`, ...(body ? { "Content-Type": "application/json" } : {}) } }, body && JSON.stringify(body));
    const mcp = (command, body = {}) => call("POST", `/fortnite/api/game/v2/profile/${player.accountId}/client/${command}?profileId=athena&rvn=-1`, body);
    const vote = async () => (await call("GET", "/fortnite/api/calendar/v1/timeline")).body.channels["community-votes"].states[0].state;
    const voteData = async () => (await mcp("QueryProfile")).body.profileChanges[0].profile.stats.attributes.vote_data;
    const settings = (body) => post(backend.port, "/admin/api/settings", undefined, body);
    await settings({ communityVote: "on" });
    const old = await vote();
    assert.equal((await mcp("ApplyVote", { offerId: old.candidates[0].offerId })).status, 200);
    assert.equal((await voteData()).votesRemaining, 0);
    await settings({ communityVoteOutfits: [bandolier, flytrap] });
    const now = await vote();
    assert.notEqual(now.electionId, old.electionId);
    assert.deepEqual(now.candidates.slice(0, 2).map(({ itemGrants }) => itemGrants[0].templateId), [bandolier[0], flytrap[0]]);
    const data = await voteData();
    assert.deepEqual([data.electionId, data.votesRemaining, data.voteHistory], [now.electionId, 1, {}]);
    assert.equal((await mcp("ApplyVote", { offerId: now.candidates[1].offerId })).status, 200);
    await settings({ communityVoteOutfits: [[bandolier[0], 5], flytrap] });
    const shop = (await get(backend.port, "/admin/api/shop?season=14")).body;
    assert.equal(shop.communityVoteOwn, "open");
    assert.deepEqual(shop.communityVoteNow.candidates.slice(0, 2).map(({ votes }) => votes), [0, 1], "a new price keeps the votes");
    assert.equal((await vote()).candidates[0].prices[0].finalPrice, 5);
  } finally {
    backend.close();
  }
}));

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
